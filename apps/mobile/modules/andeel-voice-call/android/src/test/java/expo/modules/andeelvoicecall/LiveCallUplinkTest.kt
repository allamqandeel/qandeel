package expo.modules.andeelvoicecall

import java.nio.ByteBuffer
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import kotlin.concurrent.thread
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** R3 WP1 — the native uplink against the rules of `live-call-uplink.ts` (`live-call-uplink.test.ts` holds the same cases). */
class LiveCallUplinkTest {
  private class Recorder : LiveCallUplink.Wire {
    val sent = ArrayList<String>()
    var abandoned = 0
    @Synchronized override fun text(value: String) { sent.add(value) }
    @Synchronized override fun binary(frame: ByteArray) {
      val b = ByteBuffer.wrap(frame)
      sent.add("e${b.getInt(4)}:A${b.getInt(8)}@${b.getInt(12)}")
    }
    override fun abandon() { abandoned += 1 }
  }

  private val packet = byteArrayOf(0x48, 7)
  private fun LiveCallUplink.speak(from: Long, to: Long) { for (ms in from..to step 20) audio(ms, packet) }
  private fun live(epoch: Long = 1): Pair<LiveCallUplink, Recorder> {
    val uplink = LiveCallUplink()
    val wire = Recorder()
    uplink.attach(wire, 0)
    uplink.resume(epoch, 0, false, 0)
    return uplink to wire
  }

  @Test fun theFrameIsTheFrozenProtocolsOwn() {
    assertArrayEquals(
      byteArrayOf(1, 1, 0, 0, 0, 0, 0, 2, 0, 0, 1, 0, 0, 0, 0x14, 0, 0, 0, 0, 0, 0x48, 7),
      LiveCallUplink.frame(2, 256, 5120, packet),
    )
  }

  @Test fun packetsAreNumberedAndOnlyALiveConnectionCarriesThem() {
    val uplink = LiveCallUplink()
    val wire = Recorder()
    uplink.speak(0, 20)
    uplink.attach(wire, 0)
    uplink.raw("HELLO")
    uplink.speak(40, 40)
    assertEquals(listOf("HELLO"), wire.sent)
    uplink.resume(3, 0, false, 0)
    uplink.speak(60, 60)
    assertEquals(listOf("HELLO", "e3:A0@0", "e3:A1@20", "e3:A2@40", "e3:A3@60"), wire.sent)
    assertEquals(4L to 3L, uplink.counters())
  }

  @Test fun aMuteStandsBetweenThePacketsItSeparatesAndSpendsNoSeq() {
    val (uplink, wire) = live()
    uplink.speak(0, 20)
    uplink.setMuted(true)
    assertEquals(40L, uplink.nextCaptureMs())
    uplink.control(1, "MUTE", false, null)
    uplink.speak(40, 60)
    uplink.control(2, "UNMUTE", false, null)
    uplink.setMuted(false)
    uplink.speak(80, 80)
    assertEquals(listOf("e1:A0@0", "e1:A1@20", "MUTE", "UNMUTE", "e1:A2@80"), wire.sent)
  }

  @Test fun aHoldClosesTheGateByItselfUntilItsMuteIsWritten() {
    val (uplink, wire) = live()
    uplink.speak(0, 0)
    uplink.held()
    uplink.speak(5000, 5020) // resumed natively while JavaScript has not heard of the hold yet
    assertEquals(listOf("e1:A0@0"), wire.sent)
    uplink.setMuted(true)
    uplink.control(1, "MUTE", false, null)
    uplink.holdBracketed()
    uplink.held() // a second hold, before JavaScript handled the first resume
    uplink.control(2, "UNMUTE", false, null)
    uplink.setMuted(false)
    uplink.speak(5040, 5040)
    assertEquals(listOf("e1:A0@0", "MUTE", "UNMUTE"), wire.sent)
    uplink.setMuted(true)
    uplink.control(3, "MUTE2", false, null)
    uplink.holdBracketed()
    uplink.control(4, "UNMUTE2", false, null)
    uplink.setMuted(false)
    uplink.speak(9000, 9000)
    assertEquals(listOf("e1:A0@0", "MUTE", "UNMUTE", "MUTE2", "UNMUTE2", "e1:A1@9000"), wire.sent)
  }

  @Test fun aResumeSettlesWhatWasAppliedAndResendsTheRestInOrderOnce() {
    val (uplink, first) = live()
    uplink.speak(0, 180)
    uplink.control(1, "P1", false, 1)
    uplink.control(2, "T2", true, null)
    uplink.control(3, "END", false, null)
    uplink.settle(3)
    uplink.detach(first)
    uplink.speak(200, 220)
    val second = Recorder()
    uplink.attach(second, 0)
    uplink.raw("HELLO")
    assertEquals(LiveCallUplink.Resent(1, 5), uplink.resume(2, 9, true, 140))
    // P1 was applied (lastMsgId 9); a typed message waits for its own ACK, so it is sent again.
    assertEquals(listOf("HELLO", "e2:A7@140", "e2:A8@160", "e2:A9@180", "T2", "e2:A10@200", "e2:A11@220"), second.sent)
    assertEquals(13, first.sent.size)
  }

  @Test fun onlyTheNewestPlayoutOfOneReplyStays() {
    val uplink = LiveCallUplink()
    for (i in 1L..5L) uplink.control(i, "P$i", false, 7)
    uplink.control(6, "Q6", false, 8)
    val wire = Recorder()
    uplink.attach(wire, 0)
    uplink.resume(1, 0, true, null)
    assertEquals(listOf("P5", "Q6"), wire.sent)
  }

  @Test fun twoSecondsOfAudioAreKept() {
    val uplink = LiveCallUplink()
    uplink.speak(0, 5000)
    val wire = Recorder()
    uplink.attach(wire, 0)
    assertEquals(100, uplink.resume(1, 0, true, 0).audio)
    assertEquals("e1:A151@3020", wire.sent.first())
  }

  @Test fun theHeartbeatNeedsNoJavaScriptAndTheOwnerBoundEndsIt() {
    val (uplink, wire) = live()
    uplink.engine(true)
    uplink.startHeartbeat(0)
    for (t in 250L..29_750L step 250) uplink.tick(t) // JavaScript says nothing for almost 30 s: the call goes on
    assertEquals(29, wire.sent.size)
    assertEquals("{\"type\":\"HEARTBEAT\",\"n\":0}", wire.sent.first())
    assertEquals(0, wire.abandoned)
    uplink.tick(30_000)
    assertEquals(1, wire.abandoned)
    uplink.speak(0, 0)
    uplink.tick(31_000)
    assertEquals("nothing goes out after it", 29, wire.sent.size)
  }

  @Test fun withoutAnEngineASilentAppHoldsTheCallNoLongerThanBefore() {
    val (uplink, wire) = live()
    uplink.engine(true)
    uplink.startHeartbeat(0)
    uplink.engine(false) // the platform ended the call; JavaScript is stuck
    uplink.tick(2_900)
    assertEquals(0, wire.abandoned)
    uplink.tick(3_000)
    assertEquals(1, wire.abandoned)
  }

  @Test fun nothingLeavesAfterTheCallIsOver() {
    val (uplink, wire) = live()
    uplink.clear()
    uplink.speak(0, 100)
    uplink.control(1, "END", false, null)
    uplink.raw("x")
    uplink.tick(60_000)
    uplink.attach(Recorder(), 0)
    assertTrue(wire.sent.isEmpty())
  }

  @Test fun aLateCloseOfAnOlderSocketLeavesTheNewOne() {
    val (uplink, first) = live()
    val second = Recorder()
    uplink.attach(second, 0)
    uplink.resume(2, 0, true, null)
    uplink.detach(first)
    uplink.speak(0, 0)
    assertEquals(listOf("e2:A0@0"), second.sent)
  }

  /** Two threads: the microphone never overtakes a MUTE, loses nothing and repeats nothing. */
  @Test fun theOrderHoldsAcrossThreads() {
    val (uplink, wire) = live()
    val done = CountDownLatch(1)
    val microphone = thread {
      for (i in 0L until 5000L) uplink.audio(i * 20, packet)
      done.countDown()
    }
    var id = 0L
    while (done.count > 0) {
      uplink.setMuted(true); uplink.control(++id, "MUTE", false, null)
      uplink.control(++id, "UNMUTE", false, null); uplink.setMuted(false)
      Thread.yield()
    }
    assertTrue(done.await(10, TimeUnit.SECONDS))
    microphone.join()
    var muted = false
    var seq = 0
    for (entry in wire.sent) when (entry) {
      "MUTE" -> muted = true
      "UNMUTE" -> muted = false
      else -> {
        assertTrue("no audio inside a mute", !muted)
        assertEquals(seq, entry.substringAfter("A").substringBefore("@").toInt())
        seq += 1
      }
    }
    assertTrue(seq > 0)
  }
}
