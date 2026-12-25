package kr.nationalgym.pt.wear

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Base64
import android.util.Log
import com.google.android.gms.wearable.PutDataRequest
import com.google.android.gms.wearable.Wearable
import kr.nationalgym.pt.link.Link

/**
 * 시험판에만 있는 입구. 폰이 없는 에뮬레이터에서 폰의 말을 넣는다. adb 셸만 가진 허용(DUMP)이 있어야 부를 수 있다.
 *   word: Ear 가 받은 것과 똑같이 넣는다 · item: 워치의 Play 서비스에 데이터 항목을 놓아 진짜 길(→ Ear.onDataChanged)로 돌아오게 한다
 *   self: 자기에게 메시지를 보낸다 · look: 지금 보일 것을 답한다
 */
class Feed : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
        val b = Base64.decode(i.getStringExtra("b") ?: "", Base64.DEFAULT); val p = goAsync()
        fun end(what: String) { Log.i(Hub.TAG, "feed $what"); p.finish() }
        when (i.getStringExtra("how")) {
            "item" -> Wearable.getDataClient(c).putDataItem(PutDataRequest.create(Link.NOW).setData(b).setUrgent()).addOnCompleteListener { end("item ${it.isSuccessful} ${it.exception}") }
            "clear" -> Wearable.getDataClient(c).deleteDataItems(android.net.Uri.parse("wear://*" + Link.NOW)).addOnCompleteListener { end("clear ${it.isSuccessful} ${it.exception}") }
            "self" -> Wearable.getNodeClient(c).localNode.addOnCompleteListener { n ->
                if (!n.isSuccessful) end("self ${n.exception}")
                else Wearable.getMessageClient(c).sendMessage(n.result.id, Link.NOW, b).addOnCompleteListener { end("self ${it.isSuccessful} ${it.exception}") }
            }
            "look" -> { p.setResultData(c.hub.look(i.getBooleanExtra("dim", false)).toString()); p.finish() }
            else -> { c.hub.heard(b, ""); end("word") }
        }
    }
}
