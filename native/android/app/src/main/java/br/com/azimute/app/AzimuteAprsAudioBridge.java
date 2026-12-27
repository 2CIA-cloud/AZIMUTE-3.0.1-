package br.com.azimute.app;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioRecord;
import android.media.AudioTrack;
import android.media.MediaRecorder;
import android.os.Build;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Ponte de audio em tempo real para cabo K1 (AudioRecord RX + AudioTrack TX).
 * - Usa AudioAttributes.USAGE_MEDIA para evitar filtragem de voz nos tons 1200/2200 Hz.
 * - Suprime decodificacao RX durante TX local (protecao half-duplex contra crosstalk no K1).
 */
public final class AzimuteAprsAudioBridge {
    private final Context appContext;
    private final AzimuteAprsModem.PacketListener packetListener;
    private final AtomicBoolean rxRunning = new AtomicBoolean(false);
    private final AtomicBoolean txActive = new AtomicBoolean(false);
    private final AtomicInteger rxLevelPct = new AtomicInteger(0);
    private final AtomicInteger rxPacketsCount = new AtomicInteger(0);
    private final AtomicInteger txPacketsCount = new AtomicInteger(0);

    private volatile AudioRecord audioRecord;
    private Thread rxThread;
    private final ExecutorService txExecutor = Executors.newSingleThreadExecutor();
    private volatile AzimuteAprsModem.AprsPacket lastPacket;

    public AzimuteAprsAudioBridge(Context context, AzimuteAprsModem.PacketListener listener) {
        this.appContext = context.getApplicationContext();
        this.packetListener = listener;
    }

    public boolean isRunning() {
        return rxRunning.get();
    }

    public int getRxLevelPct() {
        return rxLevelPct.get();
    }

    public int getRxPacketsCount() {
        return rxPacketsCount.get();
    }

    public int getTxPacketsCount() {
        return txPacketsCount.get();
    }

    public AzimuteAprsModem.AprsPacket getLastPacket() {
        return lastPacket;
    }

    public synchronized boolean startRx() {
        if (rxRunning.get()) return true;

        int minBuf = AudioRecord.getMinBufferSize(
            AzimuteAprsModem.SAMPLE_RATE,
            AudioFormat.CHANNEL_IN_MONO,
            AudioFormat.ENCODING_PCM_16BIT
        );
        if (minBuf <= 0) minBuf = AzimuteAprsModem.SAMPLE_RATE / 2;
        final int bufShorts = Math.max(2048, minBuf);

        AudioRecord rec = null;
        int[] sources = new int[] {
            MediaRecorder.AudioSource.MIC,
            MediaRecorder.AudioSource.VOICE_RECOGNITION,
            MediaRecorder.AudioSource.DEFAULT
        };
        for (int src : sources) {
            try {
                AudioRecord candidate = new AudioRecord(
                    src,
                    AzimuteAprsModem.SAMPLE_RATE,
                    AudioFormat.CHANNEL_IN_MONO,
                    AudioFormat.ENCODING_PCM_16BIT,
                    bufShorts * 2
                );
                if (candidate.getState() == AudioRecord.STATE_INITIALIZED) {
                    rec = candidate;
                    break;
                } else {
                    candidate.release();
                }
            } catch (Exception ignored) {}
        }

        if (rec == null) return false;

        final AudioRecord activeRec = rec;
        audioRecord = activeRec;
        rxRunning.set(true);

        final AzimuteAprsModem.AprsStreamDecoder decoder = new AzimuteAprsModem.AprsStreamDecoder(pkt -> {
            lastPacket = pkt;
            rxPacketsCount.incrementAndGet();
            if (packetListener != null) {
                packetListener.onPacket(pkt);
            }
        });

        rxThread = new Thread(() -> {
            short[] buffer = new short[1024];
            try {
                activeRec.startRecording();
                while (rxRunning.get()) {
                    int read = activeRec.read(buffer, 0, buffer.length);
                    if (read <= 0) continue;

                    // Medicao RMS para calibracao visual na bancada (0..100)
                    long sumSq = 0;
                    for (int i = 0; i < read; i++) {
                        long v = buffer[i];
                        sumSq += v * v;
                    }
                    double rms = Math.sqrt(sumSq / (double) read);
                    int pct = Math.max(0, Math.min(100, (int) Math.round((rms / 12000.0) * 100.0)));
                    rxLevelPct.set(pct);

                    if (!txActive.get()) {
                        decoder.processSamples(buffer, read);
                    }
                }
            } catch (Exception ignored) {
            } finally {
                rxLevelPct.set(0);
            }
        }, "AzimuteAprsRx");
        rxThread.start();
        return true;
    }

    public synchronized void stopRx() {
        rxRunning.set(false);
        AudioRecord rec = audioRecord;
        audioRecord = null;
        if (rec != null) {
            try { rec.stop(); } catch (Exception ignored) {}
            try { rec.release(); } catch (Exception ignored) {}
        }
        if (rxThread != null) {
            try { rxThread.join(400); } catch (InterruptedException ignored) {}
            rxThread = null;
        }
    }

    public void sendPacketAsync(
        String srcCall,
        int srcSsid,
        String dstCall,
        int dstSsid,
        String path,
        String info,
        int preambleMs,
        double gain,
        Runnable onComplete
    ) {
        txExecutor.execute(() -> {
            byte[] infoBytes = (info != null ? info : "").getBytes(StandardCharsets.UTF_8);
            byte[] frame = AzimuteAprsModem.buildAx25Frame(srcCall, srcSsid, dstCall, dstSsid, path, infoBytes);
            short[] pcm = AzimuteAprsModem.encodeAx25ToPcm(frame, preambleMs, gain);
            if (playPcmBlocking(pcm)) {
                txPacketsCount.incrementAndGet();
            }
            if (onComplete != null) onComplete.run();
        });
    }

    public void playTestToneAsync(double freqHz, int durationMs, double gain, Runnable onComplete) {
        txExecutor.execute(() -> {
            short[] pcm = AzimuteAprsModem.generateCalibrationTone(freqHz, durationMs, gain);
            playPcmBlocking(pcm);
            if (onComplete != null) onComplete.run();
        });
    }

    private boolean playPcmBlocking(short[] pcm) {
        if (pcm == null || pcm.length == 0) return false;
        txActive.set(true);
        AudioManager am = (AudioManager) appContext.getSystemService(Context.AUDIO_SERVICE);
        AudioFocusRequest focusReq = null;

        try {
            if (am != null) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    focusReq = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
                        .setAudioAttributes(
                            new AudioAttributes.Builder()
                                .setUsage(AudioAttributes.USAGE_MEDIA)
                                .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                                .build()
                        )
                        .build();
                    am.requestAudioFocus(focusReq);
                } else {
                    am.requestAudioFocus(null, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK);
                }
            }

            int byteLen = pcm.length * 2;
            int minBuf = AudioTrack.getMinBufferSize(
                AzimuteAprsModem.SAMPLE_RATE,
                AudioFormat.CHANNEL_OUT_MONO,
                AudioFormat.ENCODING_PCM_16BIT
            );
            int bufSize = Math.max(byteLen, Math.max(4096, minBuf));

            AudioTrack track = new AudioTrack.Builder()
                .setAudioAttributes(
                    new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_MEDIA)
                        .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                        .build()
                )
                .setAudioFormat(
                    new AudioFormat.Builder()
                        .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                        .setSampleRate(AzimuteAprsModem.SAMPLE_RATE)
                        .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                        .build()
                )
                .setBufferSizeInBytes(bufSize)
                .setTransferMode(AudioTrack.MODE_STATIC)
                .build();

            track.write(pcm, 0, pcm.length);
            track.play();

            long durationMs = (long) Math.ceil((pcm.length * 1000.0) / AzimuteAprsModem.SAMPLE_RATE) + 80L;
            Thread.sleep(durationMs);

            try { track.stop(); } catch (Exception ignored) {}
            try { track.release(); } catch (Exception ignored) {}
            return true;
        } catch (Exception ignored) {
            return false;
        } finally {
            if (am != null) {
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && focusReq != null) {
                        am.abandonAudioFocusRequest(focusReq);
                    } else {
                        am.abandonAudioFocus(null);
                    }
                } catch (Exception ignored) {}
            }
            // Aguarda 120 ms antes de reabrir RX para evitar eco de cauda do VOX
            try { Thread.sleep(120); } catch (InterruptedException ignored) {}
            txActive.set(false);
        }
    }
}
