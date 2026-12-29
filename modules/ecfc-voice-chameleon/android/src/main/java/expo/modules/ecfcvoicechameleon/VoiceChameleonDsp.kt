package expo.modules.ecfcvoicechameleon

import org.json.JSONObject
import kotlin.math.*
import java.util.concurrent.CancellationException

internal const val AUDIO_RATE = 24000
internal data class EffectParams(val speed: Double,val pitch: Double,val formant: Double,val keepDuration: Boolean,
  val dynamicSpeed: Boolean,val dynamicDepth: Double,val ringHz: Double,val ringMix: Double,val lowHz: Double,val highHz: Double,
  val delayMs: Double,val delayMix: Double,val reverbMix: Double,val saturation: Double,val noise: Double) {
  companion object {
    fun parse(raw: String): EffectParams {
      require(raw.length <= 4096)
      val p=JSONObject(raw)
      fun bounded(name:String,lo:Double,hi:Double):Double {
        val value=p.getDouble(name);require(value.isFinite()&&value in lo..hi);return value
      }
      return EffectParams(bounded("speed",.8,1.8),bounded("pitch",-8.0,10.0),bounded("formant",-.35,.35),p.getBoolean("keepDuration"),
        p.getBoolean("dynamicSpeed"),bounded("dynamicDepth",0.0,.035),bounded("ringHz",0.0,160.0),bounded("ringMix",0.0,.65),
        bounded("lowHz",2000.0,10000.0),bounded("highHz",30.0,350.0),bounded("delayMs",0.0,280.0),bounded("delayMix",0.0,.32),
        bounded("reverbMix",0.0,.32),bounded("saturation",0.0,.4),bounded("noise",0.0,.002))
    }
  }
}
internal data class DspResult(val pcm:FloatArray,val durationMs:Int,val waveform:List<Double>)
internal fun checkCancelled(cancelled:()->Boolean){if(cancelled())throw CancellationException("CHAMELEON_CANCELLED")}
private fun interpolate(x:FloatArray,position:Double):Float {
 val p=position.coerceIn(0.0,(x.size-1).toDouble());val i=floor(p).toInt();val r=p-i
 return (x[i]*(1-r)+x[min(i+1,x.size-1)]*r).toFloat()
}
internal fun resample(x:FloatArray,n:Int,depth:Double=0.0,cycles:Int=1,cancelled:()->Boolean={false}):FloatArray {
 val dx=(x.size-1).toDouble()/max(1,n-1)
 return FloatArray(n){i->if(i%4096==0)checkCancelled(cancelled);val t=i.toDouble()/max(1,n-1)
  val warp=if(depth!=0.0)sin(2*PI*cycles*t)/(2*PI*cycles)*depth else 0.0
  interpolate(x,(i+warp*(n-1))*dx)
 }
}
/** Same bounded waveform-similarity overlap-add and endpoint mapping as Web. */
private fun stretch(x:FloatArray,n:Int,rate:Int,cancelled:()->Boolean):FloatArray {
 if(x.size==n)return x
 val grain=(rate*.04).roundToInt();val overlap=(rate*.012).roundToInt();val hop=grain-overlap;val search=(rate*.008).roundToInt()
 if(x.size<grain*2||n<grain*2)return resample(x,n,cancelled=cancelled)
 val y=FloatArray(n);val last=max(0,x.size-grain);var first=true
 for(out in 0 until n step hop){
  checkCancelled(cancelled)
  val chunk=min(grain,n-out);val expected=(out.toDouble()/max(1,n-grain)*last).roundToInt()
  var pos=expected.coerceIn(0,last)
  if(!first&&out+grain<n){
   var best=Double.NEGATIVE_INFINITY
   val lo=max(0,pos-search);val hi=min(last,pos+search)
   for(candidate in lo..hi step 4){var cross=0.0;var powerA=1e-9;var powerB=1e-9
    for(i in 0 until overlap step 4){val a=y[out+i].toDouble();val b=x[candidate+i].toDouble();cross+=a*b;powerA+=a*a;powerB+=b*b}
    val score=cross/sqrt(powerA*powerB)-abs(candidate-expected).toDouble()/(search+1)*.035
    if(score>best){best=score;pos=candidate}
   }
  }else if(out+grain>=n)pos=max(0,x.size-chunk)
  for(i in 0 until chunk){
   val value=x.getOrElse(pos+i){0f}
   if(!first&&i<overlap){val t=(i+1).toDouble()/(overlap+1);val weight=.5-.5*cos(PI*t);y[out+i]=(y[out+i]*(1-weight)+value*weight).toFloat()}
   else y[out+i]=value
  }
  first=false;if(out+grain>=n)break
 }
 return y
}
internal fun lowpass(x:FloatArray,cut:Double,rate:Int){
 val alpha=1-exp(-2*PI*cut/rate);var a=0.0
 for(i in x.indices){a+=alpha*(x[i]-a);x[i]=a.toFloat()}
}
private fun highpass(x:FloatArray,cut:Double,rate:Int){
 val alpha=1-exp(-2*PI*cut/rate);var a=0.0
 for(i in x.indices){val v=x[i];a+=alpha*(v-a);x[i]=(v-a).toFloat()}
}
private fun resonance(x:FloatArray,center:Double,db:Double,rate:Int){
 val A=10.0.pow(db/40);val w=2*PI*center/rate;val alpha=sin(w)/(2*.85);val c=cos(w);val a0=1+alpha/A
 val b0=(1+alpha*A)/a0;val b1=-2*c/a0;val b2=(1-alpha*A)/a0;val a1=-2*c/a0;val a2=(1-alpha/A)/a0
 var x1=0.0;var x2=0.0;var y1=0.0;var y2=0.0
 for(i in x.indices){val v=x[i].toDouble();val z=b0*v+b1*x1+b2*x2-a1*y1-a2*y2;x2=x1;x1=v;y2=y1;y1=z;x[i]=z.toFloat()}
}
internal fun renderEffect(source:FloatArray,p:EffectParams,maxSeconds:Int,cancelled:()->Boolean):DspResult {
 val rate=AUDIO_RATE
 require(maxSeconds in listOf(15,30,45,60)&&source.size in rate..maxSeconds*rate&&source.all{it.isFinite()})
 val desired=if(p.keepDuration)source.size else (source.size/p.speed).roundToInt()
 val n=desired.coerceIn(rate,maxSeconds*rate)
 val pitch=2.0.pow(p.pitch/12);val pitchLen=max(1,(source.size/pitch).roundToInt())
 val pitched=resample(source,pitchLen,if(p.dynamicSpeed)p.dynamicDepth else 0.0,max(1,(source.size.toDouble()/rate*1.3).roundToInt()),cancelled)
 val out=stretch(pitched,n,rate,cancelled);checkCancelled(cancelled)
 highpass(out,p.highHz,rate);lowpass(out,p.lowHz,rate)
 if(p.formant!=0.0){val shift=2.0.pow(p.formant);for(hz in listOf(650.0,1500.0,2450.0)){resonance(out,hz,-abs(p.formant)*7,rate);resonance(out,hz*shift,abs(p.formant)*10,rate)}}
 var seed=0x5f3759df
 if(p.ringMix!=0.0||p.saturation!=0.0||p.noise!=0.0)for(i in out.indices){
  if(i%4096==0)checkCancelled(cancelled);var v=out[i].toDouble()
  if(p.ringMix!=0.0)v*=1-p.ringMix+p.ringMix*sin(2*PI*p.ringHz*i/rate+.2*sin(2*PI*2.1*i/rate))
  if(p.saturation!=0.0){val gain=1+p.saturation*3;v=v*(1-p.saturation)+tanh(gain*v)/tanh(gain)*p.saturation}
  if(p.noise!=0.0){seed=seed*1664525+1013904223;v+=((seed.toLong() and 0xffffffffL)/4294967295.0*2-1)*p.noise}
  out[i]=v.toFloat()
 }
 if(p.delayMs!=0.0&&p.delayMix!=0.0||p.reverbMix!=0.0){
  val dry=out.copyOf();val taps=mutableListOf<Pair<Int,Double>>()
  if(p.delayMs!=0.0&&p.delayMix!=0.0)taps.add((rate*p.delayMs/1000).roundToInt() to p.delayMix)
  if(p.reverbMix!=0.0)for((ms,gain)in listOf(29 to .45,47 to .32,71 to .23,109 to .16))taps.add((rate*ms/1000.0).roundToInt() to p.reverbMix*gain)
  for(i in out.indices){if(i%4096==0)checkCancelled(cancelled);var wet=0.0;for((delay,gain)in taps)if(i>=delay)wet+=dry[i-delay]*gain;out[i]=(dry[i]+wet*min(1.0,(out.size-i)/(rate*.008))).toFloat()}
 }
 var peak=0.0;var sourceEnergy=0.0;var outputEnergy=0.0
 for(v in source)sourceEnergy+=v.toDouble()*v;for(v in out){peak=max(peak,abs(v.toDouble()));outputEnergy+=v.toDouble()*v}
 val inRms=sqrt(sourceEnergy/source.size);val outRms=sqrt(outputEnergy/out.size);val match=if(outRms>0&&inRms>0)(inRms/outRms).coerceIn(.75,1.5)else 1.0
 val gain=min(match,if(peak>0).94/peak else 1.5)
 for(i in out.indices)out[i]=(out[i]*gain).coerceIn(-.94,.94).toFloat()
 checkCancelled(cancelled)
 val wave=List(40){bin->var v=0.0;for(i in (bin*out.size/40) until ((bin+1)*out.size/40))v=max(v,abs(out[i].toDouble()));v}
 return DspResult(out,ceil(out.size*1000.0/rate).toInt(),wave)
}