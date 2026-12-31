import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {isCassetteDrop} from '../src/features/easmusic/cassette-drop'
test('a release must actually fall inside the measured recorder, with malformed bounds rejected',()=>{
 const bounds={x:25,y:90,width:320,height:140}
 assert.equal(isCassetteDrop(bounds,180,160),true)
 assert.equal(isCassetteDrop(bounds,24,160),false)
 assert.equal(isCassetteDrop(bounds,180,231),false)
 assert.equal(isCassetteDrop({...bounds,width:0},25,160),false)
 assert.equal(isCassetteDrop(bounds,NaN,160),false)
})
test('recorder keeps actual queue, account fencing, and a no-navigation drag drop',()=>{
 const deck=readFileSync('src/features/easmusic/CassetteDeck.tsx','utf8')
 const screens=readFileSync('src/features/easmusic/screens.tsx','utf8')
 const player=readFileSync('src/features/easmusic/EasMusicPlayer.tsx','utf8')
 for(const token of ['measureInWindow','isCassetteDrop','await play(song,songs)','owner.current!==generation','cancelAnimation(rotation)','player.isPlaying','cassette-click.wav','PlaybackQueueSheet']) assert.ok(deck.includes(token),token)
 for(const token of ['<Page root title="EasMusic"','<CassetteDeck','/easmusic/search','/easmusic/local','/easmusic/contribute']) assert.ok(screens.includes(token),token)
 assert.ok(player.includes('selectQueueItem'))
 const wav=readFileSync('assets/audio/cassette-click.wav')
 assert.equal(wav.toString('ascii',0,4),'RIFF')
 assert.ok(wav.length<10000)
})

test('cassette shelf displays one compact row of at most two songs without horizontal scroll',()=>{
 const deck=readFileSync('src/features/easmusic/CassetteDeck.tsx','utf8')
 assert.ok(deck.includes('testID="easmusic-cassette-row"'))
 assert.ok(deck.includes('visibleCassetteSongs(songs).map'))
 assert.match(deck,/shelf:\{flexDirection:'row',columnGap:8,justifyContent:'center'/)
 assert.match(deck,/shelfItem:\{flex:1,minWidth:0,maxWidth:220/)
 assert.doesNotMatch(deck,/<ScrollView horizontal|flexWrap:'wrap'/)
 assert.match(deck,/small\?2:1/)
})
