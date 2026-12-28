package expo.modules.ecfcvoicechameleon

import org.junit.Assert.*
import org.junit.Test
import java.util.concurrent.CancellationException
import kotlin.math.*

class VoiceChameleonDspTest {
 private val neutral=EffectParams(1.0,0.0,0.0,true,false,0.0,0.0,0.0,10000.0,55.0,0.0,0.0,0.0,0.0,0.0)
 private fun audio(seconds:Int)=FloatArray(AUDIO_RATE*seconds){i->(.42*sin(2*PI*182*i/AUDIO_RATE)+.11*sin(2*PI*431*i/AUDIO_RATE)).toFloat()}
 @Test fun alienSpeedsUpAndUsesRealWaveform(){
  val source=audio(15);val original=source.copyOf()
  val p=neutral.copy(speed=1.4,pitch=4.2,formant=.18,keepDuration=false,dynamicSpeed=true,dynamicDepth=.025,ringHz=31.0,ringMix=.32)
  val result=renderEffect(source,p,15){false}
  assertEquals(10715,result.durationMs);assertArrayEquals(original,source,0f)
  assertEquals(40,result.waveform.size);assertTrue(result.waveform.all{it in 0.0..0.941})
  assertTrue(result.pcm.all{it.isFinite()&&abs(it)<=.94001f})
 }
 @Test fun slowEffectsCannotExceedCurrentPermission(){
  val source=audio(15)
  val result=renderEffect(source,neutral.copy(speed=.8,keepDuration=false,pitch=-3.0),15){false}
  assertEquals(15000,result.durationMs);assertEquals(source.size,result.pcm.size)
  assertThrows(IllegalArgumentException::class.java){renderEffect(audio(16),neutral.copy(speed=1.4,keepDuration=false),15){false}}
 }
 @Test fun cancellationAbortsAndAlternativeEffectsDiffer(){
  val source=audio(3)
  assertThrows(CancellationException::class.java){renderEffect(source,neutral,15){true}}
  val low=renderEffect(source,neutral.copy(pitch=-4.5,formant=-.23),15){false}
  val high=renderEffect(source,neutral.copy(pitch=6.0,formant=.3),15){false}
  assertFalse(low.pcm.contentEquals(high.pcm));assertEquals(3000,low.durationMs);assertEquals(3000,high.durationMs)
 }
}
