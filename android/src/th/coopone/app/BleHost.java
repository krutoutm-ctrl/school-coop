package th.coopone.app;

import android.bluetooth.*;
import android.bluetooth.le.*;
import android.content.Context;
import android.os.ParcelUuid;
import java.io.ByteArrayOutputStream;
import java.util.Arrays;
import java.util.UUID;

/** เปิดมือถือเป็นอุปกรณ์ BLE ให้เครื่องแม่ (Web Bluetooth) เชื่อมเข้ามาทีละเครื่อง */
@SuppressWarnings({"deprecation", "MissingPermission"})
class BleHost {
    static final UUID SERVICE = UUID.fromString("c0091e00-5c0a-4d1b-9a53-0c00b0e00001");
    static final UUID CMD = UUID.fromString("c0091e00-5c0a-4d1b-9a53-0c00b0e00002");
    static final UUID STATUS = UUID.fromString("c0091e00-5c0a-4d1b-9a53-0c00b0e00003");
    static final UUID DATA = UUID.fromString("c0091e00-5c0a-4d1b-9a53-0c00b0e00004");

    interface Events extends LinkProtocol.Listener { void onError(String message); }

    private final Context ctx;
    private final Events ev;
    private final LinkProtocol link;
    private BluetoothGattServer server;
    private BluetoothLeAdvertiser adv;
    private BluetoothDevice peer;
    private final ByteArrayOutputStream prepared = new ByteArrayOutputStream();

    BleHost(Context ctx, byte[] payload, Events ev) {
        this.ctx = ctx;
        this.ev = ev;
        this.link = new LinkProtocol(payload, ev);
    }

    void start() {
        BluetoothManager bm = (BluetoothManager) ctx.getSystemService(Context.BLUETOOTH_SERVICE);
        BluetoothAdapter a = bm == null ? null : bm.getAdapter();
        adv = a == null ? null : a.getBluetoothLeAdvertiser();
        if (adv == null) { ev.onError("มือถือรุ่นนี้เชื่อมบลูทูธแบบตรงไม่ได้ ใช้การส่งไฟล์หรือ QR แทน"); return; }
        server = bm.openGattServer(ctx, gatt);
        if (server == null) { ev.onError("เปิดบลูทูธไม่สำเร็จ ลองปิดแล้วเปิดบลูทูธใหม่"); return; }
        BluetoothGattService s = new BluetoothGattService(SERVICE, BluetoothGattService.SERVICE_TYPE_PRIMARY);
        s.addCharacteristic(new BluetoothGattCharacteristic(CMD, BluetoothGattCharacteristic.PROPERTY_WRITE, BluetoothGattCharacteristic.PERMISSION_WRITE));
        s.addCharacteristic(new BluetoothGattCharacteristic(STATUS, BluetoothGattCharacteristic.PROPERTY_READ, BluetoothGattCharacteristic.PERMISSION_READ));
        s.addCharacteristic(new BluetoothGattCharacteristic(DATA, BluetoothGattCharacteristic.PROPERTY_READ, BluetoothGattCharacteristic.PERMISSION_READ));
        if (!server.addService(s)) { ev.onError("เปิดบริการบลูทูธไม่สำเร็จ"); stop(); }
        // เริ่มประกาศตัวเมื่อเพิ่มบริการเสร็จ (onServiceAdded)
    }

    private void advertise(boolean withName) {
        BluetoothLeAdvertiser a = adv;
        if (a == null) return;
        AdvertiseSettings set = new AdvertiseSettings.Builder()
            .setAdvertiseMode(AdvertiseSettings.ADVERTISE_MODE_LOW_LATENCY)
            .setTxPowerLevel(AdvertiseSettings.ADVERTISE_TX_POWER_HIGH)
            .setConnectable(true).build();
        AdvertiseData d = new AdvertiseData.Builder().addServiceUuid(new ParcelUuid(SERVICE)).build();
        AdvertiseData r = new AdvertiseData.Builder().setIncludeDeviceName(withName).build();
        adCb = new AdCallback(withName);
        a.startAdvertising(set, d, r, adCb);
    }

    private AdCallback adCb;

    private class AdCallback extends AdvertiseCallback {
        final boolean named;
        AdCallback(boolean named) { this.named = named; }
        @Override public void onStartSuccess(AdvertiseSettings s) { ev.onState("on"); }
        @Override public void onStartFailure(int e) {
            // ชื่อเครื่องยาวเกินไป: ประกาศแบบไม่มีชื่อ
            if (e == ADVERTISE_FAILED_DATA_TOO_LARGE && named) advertise(false);
            else if (e != ADVERTISE_FAILED_ALREADY_STARTED) ev.onError("เปิดบลูทูธไม่สำเร็จ (รหัส " + e + ") ลองปิดแล้วเปิดบลูทูธใหม่");
        }
    }

    void stop() {
        try { if (adv != null && adCb != null) adv.stopAdvertising(adCb); } catch (RuntimeException ignored) { }
        try { if (server != null) { if (peer != null) server.cancelConnection(peer); server.close(); } } catch (RuntimeException ignored) { }
        adv = null; server = null; peer = null;
    }

    private void reply(BluetoothDevice d, int id, int status, int offset, byte[] v) {
        BluetoothGattServer s = server;
        if (s != null) s.sendResponse(d, id, status, offset, v);
    }

    private final BluetoothGattServerCallback gatt = new BluetoothGattServerCallback() {
        @Override public void onServiceAdded(int status, BluetoothGattService s) {
            if (status == BluetoothGatt.GATT_SUCCESS) advertise(true); else ev.onError("เปิดบริการบลูทูธไม่สำเร็จ (รหัส " + status + ")");
        }

        @Override public void onConnectionStateChange(BluetoothDevice d, int status, int state) {
            if (state == BluetoothProfile.STATE_DISCONNECTED && d.equals(peer)) {
                peer = null; prepared.reset(); link.reset(); ev.onState("off");
            }
        }

        // อุปกรณ์บลูทูธอื่น (หูฟัง นาฬิกา) อาจแจ้งเชื่อมต่อมาที่นี่ด้วย จึงนับเครื่องแม่จากคำสั่งแรกที่ส่งเข้ามา
        private boolean mine(BluetoothDevice d) {
            if (peer == null) { peer = d; prepared.reset(); link.reset(); ev.onState("link"); }
            return d.equals(peer);
        }

        @Override public void onCharacteristicReadRequest(BluetoothDevice d, int id, int offset, BluetoothGattCharacteristic c) {
            if (!mine(d)) { reply(d, id, BluetoothGatt.GATT_FAILURE, offset, null); return; }
            byte[] v = DATA.equals(c.getUuid()) ? link.data() : link.status();
            if (offset > v.length) reply(d, id, BluetoothGatt.GATT_INVALID_OFFSET, offset, null);
            else reply(d, id, BluetoothGatt.GATT_SUCCESS, offset, Arrays.copyOfRange(v, offset, v.length));
        }

        @Override public void onCharacteristicWriteRequest(BluetoothDevice d, int id, BluetoothGattCharacteristic c, boolean prep, boolean respond, int offset, byte[] v) {
            boolean good = mine(d) && CMD.equals(c.getUuid());
            if (good && prep) {
                // ข้อความยาวกว่า MTU ถูกแบ่งส่งเป็นท่อน รวมให้ครบก่อน
                good = offset == prepared.size() && offset + v.length <= 512;
                if (good) prepared.write(v, 0, v.length);
            } else if (good) good = link.command(v);
            if (respond) reply(d, id, good ? BluetoothGatt.GATT_SUCCESS : BluetoothGatt.GATT_FAILURE, offset, v);
        }

        @Override public void onExecuteWrite(BluetoothDevice d, int id, boolean execute) {
            boolean good = mine(d);
            if (good && execute) good = link.command(prepared.toByteArray());
            if (d.equals(peer)) prepared.reset();
            reply(d, id, good ? BluetoothGatt.GATT_SUCCESS : BluetoothGatt.GATT_FAILURE, 0, null);
        }
    };
}
