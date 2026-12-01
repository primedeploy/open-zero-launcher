package expo.modules.widgethost

import android.appwidget.AppWidgetHostView
import android.appwidget.AppWidgetManager
import android.content.Context
import android.os.Build
import android.os.Bundle
import android.util.Log
import android.util.SizeF
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView

/**
 * Renders one bound Android widget. React Native sizes this view; the widget's
 * native [AppWidgetHostView] fills it and is told its size in dp.
 */
class WidgetHostView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  // React Native does not measure native children it does not manage.
  override val shouldUseAndroidLayout = true

  private val onWidgetError by EventDispatcher()

  private var appWidgetId = AppWidgetManager.INVALID_APPWIDGET_ID
  private var hostView: AppWidgetHostView? = null

  fun setAppWidgetId(id: Int) {
    if (id == appWidgetId && hostView != null) return
    appWidgetId = id
    removeAllViews()
    hostView = null

    val info = try {
      AppWidgetManager.getInstance(context).getAppWidgetInfo(id)
    } catch (e: Exception) {
      Log.w("WidgetHost", "getAppWidgetInfo failed for $id", e)
      null
    }
    if (info == null) {
      // The widget's app was uninstalled or the id is no longer bound.
      onWidgetError(mapOf("appWidgetId" to id))
      return
    }

    val view = WidgetHostHolder.host(context).createView(context, id, info)
    view.layoutParams = LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT)
    addView(view)
    hostView = view
    reportSize()
  }

  override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
    super.onSizeChanged(w, h, oldw, oldh)
    reportSize()
  }

  private fun reportSize() {
    val view = hostView ?: return
    if (width == 0 || height == 0) return
    val density = resources.displayMetrics.density
    val widthDp = width / density
    val heightDp = height / density
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        view.updateAppWidgetSize(Bundle(), listOf(SizeF(widthDp, heightDp)))
      } else {
        @Suppress("DEPRECATION")
        view.updateAppWidgetSize(
          null,
          widthDp.toInt(),
          heightDp.toInt(),
          widthDp.toInt(),
          heightDp.toInt()
        )
      }
    } catch (e: Exception) {
      Log.w("WidgetHost", "updateAppWidgetSize failed for $appWidgetId", e)
    }
  }
}
