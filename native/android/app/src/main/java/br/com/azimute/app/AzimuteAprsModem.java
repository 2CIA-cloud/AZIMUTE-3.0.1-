package br.com.azimute.app;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Modem AFSK 1200 baud (Bell 202) e framing HDLC / AX.25 / APRS.
 * - Mark: 1200 Hz | Space: 2200 Hz | Taxa de amostragem: 22050 Hz (16-bit PCM mono)
 * - Suporta preambulo configuravel para abertura limpa de VOX no cabo K1.
 */
public final class AzimuteAprsModem {
    public static final int SAMPLE_RATE = 22050;
    public static final double BAUD_RATE = 1200.0;
    public static final double MARK_HZ = 1200.0;
    public static final double SPACE_HZ = 2200.0;

    private AzimuteAprsModem() {}

    public static final class AprsPacket {
        public final String srcCall;
        public final int srcSsid;
        public final String dstCall;
        public final int dstSsid;
        public final String path;
        public final String info;
        public final byte[] rawFrame;
        public final long timestampMs;

        public AprsPacket(String srcCall, int srcSsid, String dstCall, int dstSsid, String path, String info, byte[] rawFrame) {
            this.srcCall = srcCall;
            this.srcSsid = srcSsid;
            this.dstCall = dstCall;
            this.dstSsid = dstSsid;
            this.path = path;
            this.info = info;
            this.rawFrame = rawFrame;
            this.timestampMs = System.currentTimeMillis();
        }

        public String getFullSrc() {
            return srcSsid > 0 ? (srcCall + "-" + srcSsid) : srcCall;
        }

        public String getFullDst() {
            return dstSsid > 0 ? (dstCall + "-" + dstSsid) : dstCall;
        }
    }

    public interface PacketListener {
        void onPacket(AprsPacket packet);
    }

    /**
     * Calcula FCS AX.25 (CRC-16-CCITT refletido, polinomio 0x8408, init 0xFFFF, xor 0xFFFF).
     */
    public static int computeAx25Fcs(byte[] data, int offset, int length) {
        int crc = 0xFFFF;
        for (int i = offset; i < offset + length; i++) {
            int b = data[i] & 0xFF;
            for (int bit = 0; bit < 8; bit++) {
                boolean xor = ((crc ^ b) & 0x01) != 0;
                crc >>>= 1;
                if (xor) {
                    crc ^= 0x8408;
                }
                b >>>= 1;
            }
        }
        return (crc ^ 0xFFFF) & 0xFFFF;
    }

    private static byte[] encodeAddress(String callsign, int ssid, boolean isLast) {
        String clean = (callsign == null ? "NOCALL" : callsign).toUpperCase(Locale.US).replaceAll("[^A-Z0-9]", "");
        if (clean.isEmpty()) clean = "NOCALL";
        if (clean.length() > 6) clean = clean.substring(0, 6);
        while (clean.length() < 6) clean += " ";

        byte[] out = new byte[7];
        for (int i = 0; i < 6; i++) {
            out[i] = (byte) ((clean.charAt(i) & 0x7F) << 1);
        }
        int ssidBits = 0x60 | ((ssid & 0x0F) << 1) | (isLast ? 0x01 : 0x00);
        out[6] = (byte) ssidBits;
        return out;
    }

    /**
     * Monta quadro AX.25 UI (Control 0x03, PID 0xF0) + FCS de 2 bytes.
     */
    public static byte[] buildAx25Frame(String srcCall, int srcSsid, String dstCall, int dstSsid, String pathCsv, byte[] infoBytes) {
        List<String> digis = new ArrayList<>();
        if (pathCsv != null && !pathCsv.trim().isEmpty()) {
            String[] parts = pathCsv.split(",");
            for (String p : parts) {
                String trimmed = p.trim();
                if (!trimmed.isEmpty()) digis.add(trimmed);
            }
        }

        ByteArrayOutputStream baos = new ByteArrayOutputStream(64 + (infoBytes != null ? infoBytes.length : 0));
        byte[] dstBytes = encodeAddress(dstCall, dstSsid, false);
        byte[] srcBytes = encodeAddress(srcCall, srcSsid, digis.isEmpty());
        baos.write(dstBytes, 0, 7);
        baos.write(srcBytes, 0, 7);

        for (int i = 0; i < digis.size(); i++) {
            String d = digis.get(i);
            String dCall = d;
            int dSsid = 0;
            int dash = d.indexOf('-');
            if (dash > 0) {
                dCall = d.substring(0, dash);
                try {
                    dSsid = Integer.parseInt(d.substring(dash + 1).trim());
                } catch (NumberFormatException ignored) {}
            }
            byte[] dBytes = encodeAddress(dCall, dSsid, i == digis.size() - 1);
            baos.write(dBytes, 0, 7);
        }

        baos.write(0x03); // UI frame
        baos.write(0xF0); // No layer 3 protocol
        if (infoBytes != null && infoBytes.length > 0) {
            baos.write(infoBytes, 0, infoBytes.length);
        }

        byte[] body = baos.toByteArray();
        int fcs = computeAx25Fcs(body, 0, body.length);
        byte[] full = new byte[body.length + 2];
        System.arraycopy(body, 0, full, 0, body.length);
        full[body.length] = (byte) (fcs & 0xFF);
        full[body.length + 1] = (byte) ((fcs >>> 8) & 0xFF);
        return full;
    }

    /**
     * Converte quadro AX.25 completo para amostras PCM 16-bit mono AFSK 1200 baud
     * com preambulo VOX em flags 0x7E, bit-stuffing e codificacao NRZI.
     */
    public static short[] encodeAx25ToPcm(byte[] frameWithFcs, int preambleMs, double gain) {
        int clampedPreambleMs = Math.max(80, Math.min(1500, preambleMs));
        double clampedGain = Math.max(0.05, Math.min(0.95, gain));

        int preambleFlags = Math.max(12, (int) Math.round(clampedPreambleMs / (8.0 * 1000.0 / BAUD_RATE)));
        int trailerFlags = 4;

        // Gera sequencia de bits NRZI
        List<Integer> nrziBits = new ArrayList<>((preambleFlags + trailerFlags + frameWithFcs.length + 16) * 8);
        int currentTone = 1; // 1 = Mark (1200 Hz), 0 = Space (2200 Hz)

        // Flags iniciais sem bit-stuffing (0x7E = 01111110 LSB first -> 0,1,1,1,1,1,1,0)
        for (int f = 0; f < preambleFlags; f++) {
            for (int b = 0; b < 8; b++) {
                int bit = (0x7E >>> b) & 0x01;
                if (bit == 0) currentTone ^= 1;
                nrziBits.add(currentTone);
            }
        }

        // Corpo + FCS com bit-stuffing (insere 0 apos cinco 1s consecutivos)
        int onesCount = 0;
        for (byte raw : frameWithFcs) {
            int val = raw & 0xFF;
            for (int b = 0; b < 8; b++) {
                int bit = (val >>> b) & 0x01;
                if (bit == 0) currentTone ^= 1;
                nrziBits.add(currentTone);

                if (bit == 1) {
                    onesCount++;
                    if (onesCount == 5) {
                        currentTone ^= 1; // Stuffed 0 bit sempre inverte tom no NRZI
                        nrziBits.add(currentTone);
                        onesCount = 0;
                    }
                } else {
                    onesCount = 0;
                }
            }
        }

        // Flags finais sem bit-stuffing
        for (int f = 0; f < trailerFlags; f++) {
            for (int b = 0; b < 8; b++) {
                int bit = (0x7E >>> b) & 0x01;
                if (bit == 0) currentTone ^= 1;
                nrziBits.add(currentTone);
            }
        }

        double samplesPerBit = SAMPLE_RATE / BAUD_RATE;
        int totalSamples = (int) Math.ceil(nrziBits.size() * samplesPerBit);
        short[] pcm = new short[totalSamples];

        double phase = 0.0;
        for (int s = 0; s < totalSamples; s++) {
            int bitIdx = Math.min(nrziBits.size() - 1, (int) (s / samplesPerBit));
            double freq = nrziBits.get(bitIdx) == 1 ? MARK_HZ : SPACE_HZ;
            phase += (2.0 * Math.PI * freq) / SAMPLE_RATE;
            if (phase >= 2.0 * Math.PI) phase -= 2.0 * Math.PI;
            pcm[s] = (short) Math.round(Math.sin(phase) * 32767.0 * clampedGain);
        }
        return pcm;
    }

    /**
     * Gera tom senoidal puro para calibracao de VOX e nivel de audio no cabo K1.
     */
    public static short[] generateCalibrationTone(double freqHz, int durationMs, double gain) {
        double f = Math.max(300.0, Math.min(3400.0, freqHz));
        int ms = Math.max(50, Math.min(3000, durationMs));
        double g = Math.max(0.05, Math.min(0.95, gain));
        int count = (int) Math.round((SAMPLE_RATE * ms) / 1000.0);
        short[] pcm = new short[count];
        double phase = 0.0;
        for (int i = 0; i < count; i++) {
            phase += (2.0 * Math.PI * f) / SAMPLE_RATE;
            if (phase >= 2.0 * Math.PI) phase -= 2.0 * Math.PI;
            // Rampa suave de 5 ms nas pontas para evitar estalos
            double env = 1.0;
            int ramp = 110;
            if (i < ramp) env = i / (double) ramp;
            else if (i > count - ramp) env = (count - i) / (double) ramp;
            pcm[i] = (short) Math.round(Math.sin(phase) * 32767.0 * g * env);
        }
        return pcm;
    }

    public static AprsPacket parseAx25Frame(byte[] frameWithFcs) {
        if (frameWithFcs == null || frameWithFcs.length < 18) return null;
        int len = frameWithFcs.length;
        int expectedFcs = (frameWithFcs[len - 2] & 0xFF) | ((frameWithFcs[len - 1] & 0xFF) << 8);
        int actualFcs = computeAx25Fcs(frameWithFcs, 0, len - 2);
        if (expectedFcs != actualFcs) return null;

        int pos = 0;
        List<String> addrs = new ArrayList<>();
        List<Integer> ssids = new ArrayList<>();
        boolean lastAddr = false;
        while (!lastAddr && pos + 7 <= len - 2) {
            StringBuilder sb = new StringBuilder(6);
            for (int i = 0; i < 6; i++) {
                char c = (char) ((frameWithFcs[pos + i] & 0xFF) >>> 1);
                if (c != ' ') sb.append(c);
            }
            int ssidByte = frameWithFcs[pos + 6] & 0xFF;
            int ssid = (ssidByte >>> 1) & 0x0F;
            lastAddr = (ssidByte & 0x01) != 0;
            addrs.add(sb.toString().trim());
            ssids.add(ssid);
            pos += 7;
        }
        if (addrs.size() < 2 || pos + 2 > len - 2) return null;

        String dstCall = addrs.get(0);
        int dstSsid = ssids.get(0);
        String srcCall = addrs.get(1);
        int srcSsid = ssids.get(1);

        StringBuilder pathSb = new StringBuilder();
        for (int i = 2; i < addrs.size(); i++) {
            if (i > 2) pathSb.append(",");
            pathSb.append(addrs.get(i));
            if (ssids.get(i) > 0) pathSb.append("-").append(ssids.get(i));
        }

        // Pula Control (0x03) e PID (0xF0)
        pos += 2;
        int infoLen = Math.max(0, (len - 2) - pos);
        String info = new String(frameWithFcs, pos, infoLen, StandardCharsets.UTF_8);
        return new AprsPacket(srcCall, srcSsid, dstCall, dstSsid, pathSb.toString(), info, frameWithFcs);
    }

    /**
     * Demodulador AFSK 1200 baud em fluxo continuo (correlator I/Q + DPLL + HDLC deframer).
     */
    public static final class AprsStreamDecoder {
        private static final int CORR_LEN = 18; // ~1 bit @ 22050 Hz
        private final double[] ring = new double[CORR_LEN];
        private final double[] cosMark = new double[CORR_LEN];
        private final double[] sinMark = new double[CORR_LEN];
        private final double[] cosSpace = new double[CORR_LEN];
        private final double[] sinSpace = new double[CORR_LEN];
        private int ringIdx = 0;

        private double bitPhase = 0.0;
        private boolean sampledThisBit = false;
        private double prevDisc = 0.0;
        private int prevToneBit = 1;

        private int shiftReg = 0;
        private int onesCount = 0;
        private boolean inFrame = false;
        private int currentByte = 0;
        private int bitCount = 0;
        private final ByteArrayOutputStream frameBuf = new ByteArrayOutputStream(512);
        private final PacketListener listener;

        public AprsStreamDecoder(PacketListener listener) {
            this.listener = listener;
            for (int i = 0; i < CORR_LEN; i++) {
                double wm = (2.0 * Math.PI * MARK_HZ * i) / SAMPLE_RATE;
                double ws = (2.0 * Math.PI * SPACE_HZ * i) / SAMPLE_RATE;
                cosMark[i] = Math.cos(wm);
                sinMark[i] = Math.sin(wm);
                cosSpace[i] = Math.cos(ws);
                sinSpace[i] = Math.sin(ws);
            }
        }

        public void processSamples(short[] samples, int length) {
            double step = BAUD_RATE / SAMPLE_RATE;
            for (int n = 0; n < length; n++) {
                ring[ringIdx] = samples[n] / 32768.0;
                ringIdx = (ringIdx + 1) % CORR_LEN;

                double mi = 0, mq = 0, si = 0, sq = 0;
                for (int k = 0; k < CORR_LEN; k++) {
                    double v = ring[(ringIdx + k) % CORR_LEN];
                    mi += v * cosMark[k];
                    mq += v * sinMark[k];
                    si += v * cosSpace[k];
                    sq += v * sinSpace[k];
                }
                double disc = (mi * mi + mq * mq) - (si * si + sq * sq);

                // DPLL: trava transicao de disc em bitPhase = 0.0 e amostra no centro do pulso (0.5)
                if ((disc >= 0 && prevDisc < 0) || (disc < 0 && prevDisc >= 0)) {
                    if (bitPhase < 0.5) {
                        bitPhase -= 0.25 * bitPhase;
                    } else {
                        bitPhase += 0.25 * (1.0 - bitPhase);
                    }
                }
                prevDisc = disc;

                bitPhase += step;
                if (!sampledThisBit && bitPhase >= 0.5) {
                    sampledThisBit = true;
                    int toneBit = disc >= 0 ? 1 : 0;
                    int nrziBit = (toneBit == prevToneBit) ? 1 : 0;
                    prevToneBit = toneBit;
                    feedHdlcBit(nrziBit);
                }
                if (bitPhase >= 1.0) {
                    bitPhase -= 1.0;
                    sampledThisBit = false;
                }
            }
        }

        private void feedHdlcBit(int bit) {
            shiftReg = ((shiftReg >>> 1) | ((bit & 0x01) << 7)) & 0xFF;
            if (shiftReg == 0x7E) {
                if (inFrame && frameBuf.size() >= 18) {
                    byte[] raw = frameBuf.toByteArray();
                    AprsPacket pkt = parseAx25Frame(raw);
                    if (pkt != null && listener != null) {
                        listener.onPacket(pkt);
                    }
                }
                frameBuf.reset();
                inFrame = true;
                onesCount = 0;
                currentByte = 0;
                bitCount = 0;
                return;
            }

            if (!inFrame) return;

            if (onesCount == 5) {
                if (bit == 0) {
                    // Descarta bit 0 inserido por bit-stuffing
                    onesCount = 0;
                    return;
                } else {
                    // 6o bit 1 seguido: pode ser flag 0x7E (01111110) no proximo bit
                    onesCount = 6;
                    return;
                }
            }
            if (onesCount >= 6) {
                // 7+ uns consecutivos = abort HDLC
                inFrame = false;
                frameBuf.reset();
                onesCount = 0;
                return;
            }

            if (bit == 1) onesCount++;
            else onesCount = 0;

            currentByte = (currentByte >>> 1) | ((bit & 0x01) << 7);
            bitCount++;
            if (bitCount == 8) {
                if (frameBuf.size() < 512) {
                    frameBuf.write(currentByte);
                } else {
                    inFrame = false;
                    frameBuf.reset();
                }
                currentByte = 0;
                bitCount = 0;
            }
        }
    }
}
