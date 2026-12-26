// Only authorized CD preview sources use the PCM tap. Default renderers elsewhere.
package expo.modules.audio

import android.content.Context
import android.os.Handler
import android.os.Looper
import androidx.media3.common.C
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.DefaultRenderersFactory
import androidx.media3.exoplayer.audio.AudioSink
import androidx.media3.exoplayer.audio.DefaultAudioSink
import androidx.media3.exoplayer.audio.TeeAudioProcessor
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.atomic.AtomicBoolean

@UnstableApi
internal class DeckPcm : TeeAudioProcessor.AudioBufferSink {
  private val main = Handler(Looper.getMainLooper())
  private val queued = AtomicBoolean(false)
  @Volatile private var consumer: ((List<Float>) -> Unit)? = null
  private var stride = 0
  private var next = 0L

  fun listen(callback: ((List<Float>) -> Unit)?) { consumer = callback }

  override fun flush(rate: Int, channels: Int, encoding: Int) {
    stride = if (encoding == C.ENCODING_PCM_16BIT && channels > 0) channels * 2 else 0
    next = 0L
  }

  override fun handleBuffer(buffer: ByteBuffer) {
    val callback = consumer ?: return
    val now = System.nanoTime()
    if (stride == 0 || now < next || buffer.remaining() < stride || !queued.compareAndSet(false, true)) return
    next = now + 32_000_000L
    val pcm = buffer.duplicate().order(ByteOrder.nativeOrder())
    val start = pcm.position()
    val frames = FloatArray(minOf(512, pcm.remaining() / stride)) { i ->
      pcm.getShort(start + i * stride) / 32768f
    }
    main.post {
      queued.set(false)
      if (consumer === callback) callback(frames.asList())
    }
  }

  fun renderers(context: Context) = object : DefaultRenderersFactory(context) {
    override fun buildAudioSink(context: Context, enableFloatOutput: Boolean, enableAudioTrackPlaybackParams: Boolean): AudioSink =
      DefaultAudioSink.Builder(context)
        .setEnableAudioTrackPlaybackParams(enableAudioTrackPlaybackParams)
        .setAudioProcessors(arrayOf(TeeAudioProcessor(this@DeckPcm)))
        .build()
  }
}
