package expo.modules.widgethost

import android.appwidget.AppWidgetHost
import android.content.Context
import android.util.Log

/**
 * Keeps one [AppWidgetHost] for the whole app process.
 *
 * Android stores the widgets bound to a host by its id, so the id must stay the
 * same across releases or the user's widgets are lost.
 */
internal object WidgetHostHolder {
  private const val TAG = "WidgetHost"
  const val HOST_ID = 0x4F5A

  @Volatile
  private var host: AppWidgetHost? = null
  private var isListening = false

  fun host(context: Context): AppWidgetHost {
    return host ?: synchronized(this) {
      host ?: AppWidgetHost(context.applicationContext, HOST_ID).also { host = it }
    }
  }

  @Synchronized
  fun startListening(context: Context) {
    if (isListening) return
    try {
      host(context).startListening()
      isListening = true
    } catch (e: Exception) {
      // Can throw while the system widget service restarts; widgets update on the next start.
      Log.w(TAG, "startListening failed", e)
    }
  }

  @Synchronized
  fun stopListening() {
    if (!isListening) return
    try {
      host?.stopListening()
    } catch (e: Exception) {
      Log.w(TAG, "stopListening failed", e)
    }
    isListening = false
  }
}
