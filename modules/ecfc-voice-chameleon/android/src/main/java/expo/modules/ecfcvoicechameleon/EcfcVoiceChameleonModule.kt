package expo.modules.ecfcvoicechameleon

import android.content.Context
import android.media.AudioFormat
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.net.Uri
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.math.*

class EcfcVoiceChameleonModule : Module() {
 private val jobs=ConcurrentHashMap<String,AtomicBoolean>()
 private fun context():Context=appContext.reactContext?:throw Exceptions.ReactContextLost()
 override fun definition()=ModuleDefinition {
  Name("EcfcVoiceChameleon")
  AsyncFunction("cancel"){requestId:String->jobs[requestId]?.set(true);Unit}
  AsyncFunction("render") Coroutine {sourceUri:String,requestId:String,paramsJson:String,maxSeconds:Int->
   require(requestId.matches(Regex("[A-Za-z0-9_-]{1,100}"))&&maxSeconds in listOf(15,30,45,60))
   val flag=AtomicBoolean(false);require(jobs.putIfAbsent(requestId,flag)==null)
   try{withContext(Dispatchers.Default){
    val ctx=context();val source=localCacheFile(ctx,sourceUri)
    val pcm=decode(source,maxSeconds){flag.get()};val result=renderEffect(pcm,EffectParams.parse(paramsJson),maxSeconds){flag.get()}
    checkCancelled{flag.get()};val output=File.createTempFile("ecfc-chameleon-",".wav",ctx.cacheDir)
    try{
     writeWave(output,result.pcm);checkCancelled{flag.get()}
     mapOf("uri" to Uri.fromFile(output).toString(),"durationMs" to result.durationMs,"sourceMs" to ceil(pcm.size*1000.0/AUDIO_RATE).toInt(),"waveform" to result.waveform)
    }catch(error:Throwable){output.delete();throw error}
   }}finally{jobs.remove(requestId,flag)}
  }
 }
 private fun localCacheFile(ctx:Context,uri:String):File{
  val u=Uri.parse(uri);require(u.scheme=="file"&&u.authority.isNullOrEmpty());val f=File(requireNotNull(u.path)).canonicalFile
  val cache=ctx.cacheDir.canonicalFile.path+File.separator
  require(f.path.startsWith(cache)&&f.isFile&&f.length() in 1..(5L*1024*1024))
  return f
 }
 /** Local audio-only MediaCodec decode. No network, raw source upload, arbitrary
  * path access, container trust, or truncation of an over-length recording. */
 private fun decode(file:File,maxSeconds:Int,cancelled:()->Boolean):FloatArray{
  val ex=MediaExtractor();var codec:MediaCodec?=null
  try{
   ex.setDataSource(file.absolutePath);require(ex.trackCount==1)
   val format=ex.getTrackFormat(0);val mime=requireNotNull(format.getString(MediaFormat.KEY_MIME));require(mime.startsWith("audio/"))
   ex.selectTrack(0);val c=MediaCodec.createDecoderByType(mime);codec=c;c.configure(format,null,null,0);c.start()
   var rate=format.getInteger(MediaFormat.KEY_SAMPLE_RATE);var channels=format.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
   require(rate in 8000..48000&&channels in 1..2)
   val mono=FloatArray(maxSeconds*48000);var count=0;var inputEnded=false;var ended=false
   val info=MediaCodec.BufferInfo();val deadline=System.nanoTime()+20_000_000_000L
   while(!ended){
    checkCancelled(cancelled);require(System.nanoTime()<deadline)
    if(!inputEnded){val index=c.dequeueInputBuffer(10_000);if(index>=0){val buffer=requireNotNull(c.getInputBuffer(index));buffer.clear();val size=ex.readSampleData(buffer,0)
      if(size<0){c.queueInputBuffer(index,0,0,0,MediaCodec.BUFFER_FLAG_END_OF_STREAM);inputEnded=true}
      else{c.queueInputBuffer(index,0,size,ex.sampleTime,0);ex.advance()}
    }}
    when(val index=c.dequeueOutputBuffer(info,10_000)){
     MediaCodec.INFO_OUTPUT_FORMAT_CHANGED->{val out=c.outputFormat;val newRate=out.getInteger(MediaFormat.KEY_SAMPLE_RATE);val newChannels=out.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
       require(newRate in 8000..48000&&newChannels in 1..2&&(count==0||newRate==rate&&newChannels==channels));rate=newRate;channels=newChannels
       require(!out.containsKey(MediaFormat.KEY_PCM_ENCODING)||out.getInteger(MediaFormat.KEY_PCM_ENCODING)==AudioFormat.ENCODING_PCM_16BIT)
     }
     MediaCodec.INFO_TRY_AGAIN_LATER,MediaCodec.INFO_OUTPUT_BUFFERS_CHANGED->Unit
     else->if(index>=0){
      try{if(info.size>0&&(info.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG)==0){
       val buffer=requireNotNull(c.getOutputBuffer(index)).order(ByteOrder.LITTLE_ENDIAN);require(info.size%(2*channels)==0&&info.offset+info.size<=buffer.capacity())
       buffer.position(info.offset);buffer.limit(info.offset+info.size)
       while(buffer.remaining()>=2*channels){require(count<maxSeconds*rate&&count<mono.size);var value=0.0;repeat(channels){value+=buffer.short.toDouble()/32768/channels};mono[count++]=value.toFloat()}
      } }finally{c.releaseOutputBuffer(index,false)}
      ended=(info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM)!=0
     }
    }
   }
   require(count in rate..maxSeconds*rate);val pcm=mono.copyOf(count);checkCancelled(cancelled)
   if(rate==AUDIO_RATE)return pcm
   if(rate>AUDIO_RATE)lowpass(pcm,10500.0,rate)
   val frames=(count.toDouble()*AUDIO_RATE/rate).roundToInt();require(frames in AUDIO_RATE..maxSeconds*AUDIO_RATE)
   return resample(pcm,frames,cancelled=cancelled)
  }finally{try{codec?.stop()}catch(_:Exception){};try{codec?.release()}catch(_:Exception){};ex.release()}
 }
 private fun writeWave(file:File,pcm:FloatArray){
  require(pcm.size in AUDIO_RATE..AUDIO_RATE*60)
  val b=ByteBuffer.allocate(44+pcm.size*2).order(ByteOrder.LITTLE_ENDIAN)
  fun ascii(v:String){b.put(v.toByteArray(Charsets.US_ASCII))}
  ascii("RIFF");b.putInt(b.capacity()-8);ascii("WAVE");ascii("fmt ");b.putInt(16);b.putShort(1.toShort());b.putShort(1.toShort());b.putInt(AUDIO_RATE);b.putInt(AUDIO_RATE*2);b.putShort(2.toShort());b.putShort(16.toShort());ascii("data");b.putInt(pcm.size*2)
  for(v in pcm)b.putShort((v.coerceIn(-1f,1f)*32767).roundToInt().toShort())
  file.outputStream().use{it.write(b.array())}
 }
}