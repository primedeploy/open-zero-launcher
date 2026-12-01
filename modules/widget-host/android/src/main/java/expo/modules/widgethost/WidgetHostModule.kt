package expo.modules.widgethost

import android.app.Activity
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProviderInfo
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.drawable.Drawable
import android.os.Build
import android.os.Process
import android.util.Base64
import android.util.Log
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.ByteArrayOutputStream
import kotlin.math.roundToInt

private const val TAG = "WidgetHost"
private const val REQUEST_BIND = 0x4F5A1
private const val REQUEST_CONFIGURE = 0x4F5A2
private const val ICON_SIZE_DP = 40

class WidgetHostModule : Module() {
  private data class PendingAdd(val appWidgetId: Int, val promise: Promise)

  private var pendingAdd: PendingAdd? = null

  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private val widgetManager: AppWidgetManager
    get() = AppWidgetManager.getInstance(context)

  override fun definition() = ModuleDefinition {
    Name("WidgetHost")

    OnCreate {
      appContext.reactContext?.let { WidgetHostHolder.startListening(it) }
    }

    OnActivityEntersForeground {
      appContext.reactContext?.let { WidgetHostHolder.startListening(it) }
    }

    OnActivityEntersBackground {
      WidgetHostHolder.stopListening()
    }

    AsyncFunction("getAvailableWidgets") {
      listAvailableWidgets()
    }

    AsyncFunction("getWidgetsInfo") { appWidgetIds: List<Int> ->
      appWidgetIds.mapNotNull { id ->
        widgetManager.getAppWidgetInfo(id)?.let { info -> describeBoundWidget(id, info) }
      }
    }

    AsyncFunction("addWidget") { provider: String, promise: Promise ->
      startAddWidget(provider, promise)
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("removeWidget") { appWidgetId: Int ->
      WidgetHostHolder.host(context).deleteAppWidgetId(appWidgetId)
    }

    OnActivityResult { activity, payload ->
      if (payload.requestCode != REQUEST_BIND && payload.requestCode != REQUEST_CONFIGURE) {
        return@OnActivityResult
      }
      val pending = pendingAdd ?: return@OnActivityResult
      if (payload.resultCode != Activity.RESULT_OK) {
        cancelPendingAdd("ERR_WIDGET_CANCELLED", "Adding the widget was cancelled")
        return@OnActivityResult
      }
      if (payload.requestCode == REQUEST_BIND) {
        configureOrFinish(activity, pending.appWidgetId)
      } else {
        finishPendingAdd(pending.appWidgetId)
      }
    }

    View(WidgetHostView::class) {
      Events("onWidgetError")
      Prop("appWidgetId") { view: WidgetHostView, appWidgetId: Int ->
        view.setAppWidgetId(appWidgetId)
      }
    }
  }

  private fun startAddWidget(provider: String, promise: Promise) {
    if (pendingAdd != null) {
      promise.reject("ERR_WIDGET_BUSY", "Another widget is being added", null)
      return
    }
    val component = ComponentName.unflattenFromString(provider)
    if (component == null) {
      promise.reject("ERR_WIDGET_PROVIDER", "Invalid widget provider: $provider", null)
      return
    }
    val activity = appContext.currentActivity
    if (activity == null) {
      promise.reject("ERR_WIDGET_ACTIVITY", "The launcher is not in the foreground", null)
      return
    }

    val host = WidgetHostHolder.host(context)
    val appWidgetId = host.allocateAppWidgetId()
    pendingAdd = PendingAdd(appWidgetId, promise)

    try {
      if (widgetManager.bindAppWidgetIdIfAllowed(appWidgetId, component)) {
        configureOrFinish(activity, appWidgetId)
      } else {
        // Asks the user to allow this launcher to create widgets.
        val intent = Intent(AppWidgetManager.ACTION_APPWIDGET_BIND)
          .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId)
          .putExtra(AppWidgetManager.EXTRA_APPWIDGET_PROVIDER, component)
        activity.startActivityForResult(intent, REQUEST_BIND)
      }
    } catch (e: Exception) {
      Log.w(TAG, "Binding widget $provider failed", e)
      cancelPendingAdd("ERR_WIDGET_BIND", e.message ?: "Could not bind the widget")
    }
  }

  private fun configureOrFinish(activity: Activity, appWidgetId: Int) {
    val info = widgetManager.getAppWidgetInfo(appWidgetId)
    if (info == null) {
      cancelPendingAdd("ERR_WIDGET_BIND", "The widget is no longer available")
      return
    }
    if (info.configure == null) {
      finishPendingAdd(appWidgetId)
      return
    }
    try {
      WidgetHostHolder.host(context).startAppWidgetConfigureActivityForResult(
        activity,
        appWidgetId,
        0,
        REQUEST_CONFIGURE,
        null
      )
    } catch (e: Exception) {
      // Some widgets declare a configuration screen that other apps cannot open.
      // The widget still works with its defaults.
      Log.w(TAG, "Could not open the configuration of widget $appWidgetId", e)
      finishPendingAdd(appWidgetId)
    }
  }

  private fun finishPendingAdd(appWidgetId: Int) {
    val pending = pendingAdd ?: return
    pendingAdd = null
    val info = widgetManager.getAppWidgetInfo(appWidgetId)
    if (info == null) {
      WidgetHostHolder.host(context).deleteAppWidgetId(appWidgetId)
      pending.promise.reject("ERR_WIDGET_BIND", "The widget is no longer available", null)
      return
    }
    pending.promise.resolve(describeBoundWidget(appWidgetId, info))
  }

  private fun cancelPendingAdd(code: String, message: String) {
    val pending = pendingAdd ?: return
    pendingAdd = null
    try {
      WidgetHostHolder.host(context).deleteAppWidgetId(pending.appWidgetId)
    } catch (e: Exception) {
      Log.w(TAG, "deleteAppWidgetId failed", e)
    }
    pending.promise.reject(code, message, null)
  }

  private fun listAvailableWidgets(): List<Map<String, Any?>> {
    val pm = context.packageManager
    val appLabels = mutableMapOf<String, String>()
    return widgetManager.getInstalledProvidersForProfile(Process.myUserHandle())
      .filter { (it.widgetCategory and AppWidgetProviderInfo.WIDGET_CATEGORY_HOME_SCREEN) != 0 }
      .map { info ->
        val packageName = info.provider.packageName
        val appLabel = appLabels.getOrPut(packageName) { loadAppLabel(pm, packageName) }
        describeProvider(info) + mapOf(
          "appLabel" to appLabel,
          "icon" to loadIconBase64(info)
        )
      }
  }

  private fun describeBoundWidget(appWidgetId: Int, info: AppWidgetProviderInfo): Map<String, Any?> {
    return describeProvider(info) + mapOf("appWidgetId" to appWidgetId)
  }

  private fun describeProvider(info: AppWidgetProviderInfo): Map<String, Any?> {
    val density = context.resources.displayMetrics.density
    val targetCellWidth = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) info.targetCellWidth else 0
    val targetCellHeight = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) info.targetCellHeight else 0
    return mapOf(
      "provider" to info.provider.flattenToString(),
      "packageName" to info.provider.packageName,
      "label" to info.loadLabel(context.packageManager),
      "minWidthDp" to (info.minWidth / density).roundToInt(),
      "minHeightDp" to (info.minHeight / density).roundToInt(),
      "targetCellWidth" to targetCellWidth,
      "targetCellHeight" to targetCellHeight
    )
  }

  private fun loadAppLabel(pm: PackageManager, packageName: String): String {
    return try {
      pm.getApplicationLabel(pm.getApplicationInfo(packageName, 0)).toString()
    } catch (e: Exception) {
      packageName
    }
  }

  private fun loadIconBase64(info: AppWidgetProviderInfo): String? {
    return try {
      val metrics = context.resources.displayMetrics
      val drawable = info.loadIcon(context, metrics.densityDpi) ?: return null
      val size = (ICON_SIZE_DP * metrics.density).roundToInt()
      drawableToBase64(drawable, size)
    } catch (e: Exception) {
      null
    }
  }

  private fun drawableToBase64(drawable: Drawable, size: Int): String {
    val bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
    val canvas = Canvas(bitmap)
    drawable.setBounds(0, 0, size, size)
    drawable.draw(canvas)
    val output = ByteArrayOutputStream()
    bitmap.compress(Bitmap.CompressFormat.PNG, 100, output)
    bitmap.recycle()
    return Base64.encodeToString(output.toByteArray(), Base64.NO_WRAP)
  }
}
