package com.oklahome.smarthome

import android.media.AudioAttributes
import android.media.Ringtone
import android.media.RingtoneManager
import android.os.Build
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class AlarmSoundModule(private val reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  private val lock = Any()
  private var activeRingtone: Ringtone? = null

  override fun getName(): String = "AlarmSound"

  @ReactMethod
  fun startAlarm() {
    synchronized(lock) {
      try {
        if (activeRingtone?.isPlaying == true) {
          return
        }
        val uri =
          RingtoneManager.getActualDefaultRingtoneUri(reactContext, RingtoneManager.TYPE_ALARM)
            ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
            ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)
            ?: return

        val ringtone = RingtoneManager.getRingtone(reactContext, uri) ?: return
        ringtone.audioAttributes =
          AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ALARM)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
          ringtone.isLooping = true
        }
        ringtone.play()
        activeRingtone = ringtone
      } catch (_: Throwable) {
        // Ignore if device has no ringtone service
      }
    }
  }

  @ReactMethod
  fun stopAlarm() {
    synchronized(lock) {
      try {
        activeRingtone?.stop()
      } catch (_: Throwable) {
        // Ignore stop errors
      } finally {
        activeRingtone = null
      }
    }
  }

  override fun invalidate() {
    stopAlarm()
    super.invalidate()
  }
}
