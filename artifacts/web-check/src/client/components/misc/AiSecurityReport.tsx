import { useState, useEffect, useCallback } from 'react';
import styled from '@emotion/styled';
import colors from 'client/styles/colors';
import Card from 'client/components/Form/Card';
import Heading from 'client/components/Form/Heading';
import type { JobsState } from 'client/jobs/types';

const apiBase = (import.meta.env.PUBLIC_API_ENDPOINT || '/api') as string;

interface Finding {
  severity: 'critical' | 'high' | 'medium' | 'low' | 'info';
  category: string;
  title: string;
  detail: string;
  fix: string;
}

interface Report {
  summary: string;
  score: number;
  findings: Finding[];
}

const SEV: Record<string, { color: string; bg: string; icon: string; label: string }> = {
  critical: { color: colors.danger,  bg: '#f803630D', icon: '☠', label: 'Critical' },
  high:     { color: colors.error,   bg: '#fca0160D', icon: '✕', label: 'High' },
  medium:   { color: colors.warning, bg: '#f6f0000D', icon: '△', label: 'Medium' },
  low:      { color: colors.info,    bg: '#04e4f40D', icon: '⚠', label: 'Low' },
  info:     { color: colors.textColorSecondary, bg: '#a4b1cd0D', icon: 'ⓘ', label: 'Info' },
};

const ORDER = ['critical', 'high', 'medium', 'low', 'info'] as const;

const Wrapper = styled(Card)`
  margin: 0 auto;
  width: 95vw;
  max-height: none;
  overflow: visible;
`;

const Header = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  flex-wrap: wrap;
  margin-bottom: 1rem;
`;

const ScoreRing = styled.div<{ score: number }>`
  display: flex;
  flex-direction: column;
  align-items: center;
  min-width: 72px;
  .ring {
    width: 64px;
    height: 64px;
    border-radius: 50%;
    border: 4px solid ${({ score }) =>
      score >= 80 ? colors.success : score >= 50 ? colors.warning : colors.danger};
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 1.3rem;
    font-weight: 700;
    color: ${({ score }) =>
      score >= 80 ? colors.success : score >= 50 ? colors.warning : colors.danger};
  }
  .label { font-size: 0.7rem; color: ${colors.textColorSecondary}; margin-top: 4px; }
`;

const Summary = styled.p`
  color: ${colors.textColorSecondary};
  font-size: 0.95rem;
  line-height: 1.6;
  margin: 0;
  flex: 1;
`;

const FindingGroup = styled.details<{ bg: string }>`
  border-radius: 6px;
  margin: 0.4rem 0;
  padding: 0.25rem 0.75rem;
  background: ${({ bg }) => bg};
  summary {
    cursor: pointer;
    font-weight: 600;
    padding: 0.4rem 0;
    list-style: none;
    display: flex;
    align-items: center;
    gap: 0.5rem;
    &::-webkit-details-marker { display: none; }
    &::before { content: '►'; font-size: 0.75rem; }
    .count { font-weight: 400; font-size: 0.85rem; color: ${colors.textColorSecondary}; }
  }
  &[open] summary::before { content: '▼'; }
`;

const FindingItem = styled.div`
  padding: 0.6rem 0;
  border-bottom: 1px solid ${colors.backgroundDarker};
  &:last-child { border-bottom: none; }
  .title { font-weight: 600; font-size: 0.9rem; margin-bottom: 4px; }
  .detail { color: ${colors.textColorSecondary}; font-size: 0.85rem; line-height: 1.5; margin-bottom: 6px; }
  .fix {
    font-size: 0.8rem;
    background: ${colors.background};
    border-left: 3px solid ${colors.primary};
    padding: 4px 8px;
    border-radius: 2px;
    color: ${colors.primary};
  }
`;

const StatusRow = styled.div`
  display: flex;
  align-items: center;
  gap: 0.75rem;
  color: ${colors.textColorSecondary};
  font-size: 0.9rem;
`;

const Spinner = styled.span`
  display: inline-block;
  width: 14px;
  height: 14px;
  border: 2px solid ${colors.textColorSecondary};
  border-top-color: ${colors.primary};
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
  @keyframes spin { to { transform: rotate(360deg); } }
`;

const ButtonRow = styled.div`
  display: flex;
  gap: 0.75rem;
  flex-wrap: wrap;
  margin-top: 0.75rem;
  align-items: center;
`;

const Btn = styled.button<{ variant?: 'primary' | 'telegram' | 'ghost' }>`
  border: none;
  border-radius: 6px;
  padding: 0.5rem 1.1rem;
  font-family: inherit;
  font-size: 0.88rem;
  font-weight: 700;
  cursor: pointer;
  transition: opacity 0.15s;
  &:hover { opacity: 0.82; }
  &:disabled { opacity: 0.4; cursor: not-allowed; }

  ${({ variant = 'primary' }) => variant === 'primary' && `
    background: ${colors.primary};
    color: ${colors.backgroundDarker};
  `}
  ${({ variant }) => variant === 'telegram' && `
    background: #229ED9;
    color: #fff;
  `}
  ${({ variant }) => variant === 'ghost' && `
    background: ${colors.backgroundDarker};
    color: ${colors.textColorSecondary};
    border: 1px solid ${colors.neutral};
  `}
`;

const ErrorMsg = styled.p`
  color: ${colors.error};
  font-size: 0.88rem;
  margin: 0.5rem 0 0;
`;

const SuccessMsg = styled.p`
  color: ${colors.success};
  font-size: 0.88rem;
  margin: 0.5rem 0 0;
`;

const TgModal = styled.div`
  background: ${colors.backgroundLighter};
  border: 1px solid ${colors.neutral};
  border-radius: 8px;
  padding: 1rem;
  margin-top: 0.75rem;

  h3 { color: ${colors.primary}; margin: 0 0 0.75rem; font-size: 1rem; }

  label { display: block; font-size: 0.82rem; color: ${colors.textColorSecondary}; margin-bottom: 4px; margin-top: 0.6rem; }

  input {
    width: 100%;
    box-sizing: border-box;
    background: ${colors.background};
    border: 1px solid ${colors.neutral};
    border-radius: 4px;
    color: ${colors.textColor};
    font-family: inherit;
    font-size: 0.88rem;
    padding: 0.4rem 0.6rem;
    &:focus { outline: 1px solid ${colors.primary}; border-color: ${colors.primary}; }
  }

  .wallet-box {
    background: ${colors.background};
    border-left: 3px solid #229ED9;
    padding: 0.5rem 0.75rem;
    border-radius: 4px;
    font-size: 0.78rem;
    color: ${colors.textColorSecondary};
    margin-top: 0.5rem;
    word-break: break-all;
    b { color: ${colors.primary}; }
  }
`;

interface Props {
  address: string;
  jobsState: JobsState;
}

const AiSecurityReport = ({ address, jobsState }: Props): JSX.Element => {
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [autoTriggered, setAutoTriggered] = useState(false);

  // Telegram panel state
  const [showTgPanel, setShowTgPanel] = useState(false);
  const [tgTargetName, setTgTargetName] = useState('');
  const [tgChatId, setTgChatId] = useState('');
  const [tgSending, setTgSending] = useState(false);
  const [tgStatus, setTgStatus] = useState<{ ok: boolean; msg: string } | null>(null);

  const settledCount = Object.values(jobsState).filter(
    (e) => e?.state === 'success' || e?.state === 'error' || e?.state === 'timed-out',
  ).length;
  const totalCount = Object.keys(jobsState).length;

  const buildData = useCallback(() => {
    const out: Record<string, any> = {};
    for (const [id, entry] of Object.entries(jobsState)) {
      if (entry?.state === 'success' && entry.raw !== undefined) out[id] = entry.raw;
    }
    return out;
  }, [jobsState]);

  const runAnalysis = useCallback(async () => {
    if (loading) return;
    setLoading(true);
    setError(null);
    setReport(null);
    setTgStatus(null);
    try {
      const data = buildData();
      const res = await fetch(`${apiBase}/ai-security-report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: address, data }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'AI service error');
      setReport(json as Report);
    } catch (err: any) {
      setError(err?.message || 'Unknown error');
    } finally {
      setLoading(false);
    }
  }, [address, buildData, loading]);

  useEffect(() => {
    if (!autoTriggered && !loading && totalCount > 0 && settledCount / totalCount >= 0.6) {
      setAutoTriggered(true);
      runAnalysis();
    }
  }, [settledCount, totalCount, autoTriggered, loading, runAnalysis]);

  // Reset when address changes
  useEffect(() => {
    setReport(null);
    setAutoTriggered(false);
    setTgStatus(null);
    setShowTgPanel(false);
  }, [address]);

  const detectChatId = async () => {
    try {
      const res = await fetch(`${apiBase}/telegram/detect-chat`);
      const data = await res.json();
      if (data.found) {
        setTgChatId(data.chatId);
        setTgStatus({ ok: true, msg: `✅ Chat ID ditemukan: ${data.chatId} (${data.name})` });
      } else {
        setTgStatus({ ok: false, msg: 'Kirim /start ke @aibughunter_id_bot dulu' });
      }
    } catch {
      setTgStatus({ ok: false, msg: 'Gagal deteksi chat ID' });
    }
  };

  const sendToTelegram = async () => {
    if (!report) return;
    setTgSending(true);
    setTgStatus(null);
    try {
      const res = await fetch(`${apiBase}/telegram/send-report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: address,
          report,
          targetName: tgTargetName || undefined,
          chatId: tgChatId || undefined,
        }),
      });
      const data = await res.json();
      if (data.ok) {
        setTgStatus({ ok: true, msg: '✅ Laporan berhasil dikirim ke Telegram!' });
        setShowTgPanel(false);
      } else {
        setTgStatus({ ok: false, msg: `❌ Gagal: ${data.error || 'Unknown error'}` });
      }
    } catch (err: any) {
      setTgStatus({ ok: false, msg: `❌ ${err?.message}` });
    } finally {
      setTgSending(false);
    }
  };

  const grouped = report
    ? ORDER.reduce((acc, sev) => {
        acc[sev] = report.findings.filter((f) => f.severity === sev);
        return acc;
      }, {} as Record<string, Finding[]>)
    : null;

  const criticalHigh = report
    ? report.findings.filter(f => f.severity === 'critical' || f.severity === 'high').length
    : 0;

  return (
    <Wrapper>
      <Heading as="h2" align="left" color={colors.primary}>
        🤖 AI Bug Hunter
      </Heading>

      {!report && !loading && !error && (
        <StatusRow>
          <Spinner />
          <span>Mengumpulkan data scan... ({settledCount}/{totalCount} selesai)</span>
        </StatusRow>
      )}

      {loading && (
        <StatusRow>
          <Spinner />
          <span>AI sedang menganalisis celah keamanan...</span>
        </StatusRow>
      )}

      {error && (
        <>
          <ErrorMsg>⚠ {error}</ErrorMsg>
          <Btn style={{ marginTop: '0.75rem' }} onClick={runAnalysis}>Coba Lagi</Btn>
        </>
      )}

      {report && (
        <>
          <Header>
            <Summary>{report.summary}</Summary>
            <ScoreRing score={report.score}>
              <div className="ring">{report.score}</div>
              <div className="label">Security Score</div>
            </ScoreRing>
          </Header>

          {ORDER.filter((sev) => grouped![sev]?.length > 0).map((sev) => {
            const meta = SEV[sev];
            const items = grouped![sev];
            return (
              <FindingGroup key={sev} bg={meta.bg} open={sev === 'critical' || sev === 'high'}>
                <summary style={{ color: meta.color }}>
                  {meta.icon} {meta.label} <span className="count">({items.length})</span>
                </summary>
                {items.map((f, i) => (
                  <FindingItem key={i}>
                    <div className="title" style={{ color: meta.color }}>
                      {f.category && (
                        <span style={{ fontSize: '0.75rem', fontWeight: 400, color: colors.textColorSecondary, marginRight: '6px' }}>
                          [{f.category}]
                        </span>
                      )}
                      {f.title}
                    </div>
                    <div className="detail">{f.detail}</div>
                    <div className="fix">💡 {f.fix}</div>
                  </FindingItem>
                ))}
              </FindingGroup>
            );
          })}

          <ButtonRow>
            <Btn onClick={runAnalysis} disabled={loading} variant="ghost">
              {loading ? 'Menganalisis...' : '↻ Analisis Ulang'}
            </Btn>
            {criticalHigh > 0 && (
              <Btn variant="telegram" onClick={() => { setShowTgPanel(!showTgPanel); setTgStatus(null); }}>
                ✈ Kirim ke Telegram {showTgPanel ? '▲' : '▼'}
              </Btn>
            )}
          </ButtonRow>

          {tgStatus && (
            tgStatus.ok
              ? <SuccessMsg>{tgStatus.msg}</SuccessMsg>
              : <ErrorMsg>{tgStatus.msg}</ErrorMsg>
          )}

          {showTgPanel && (
            <TgModal>
              <h3>✈ Kirim Laporan Bug Bounty ke Telegram</h3>

              <label>Nama Perusahaan / Target (opsional)</label>
              <input
                type="text"
                placeholder={`Contoh: PT ${address.replace(/^www\./,'').split('.')[0].toUpperCase()} Security Team`}
                value={tgTargetName}
                onChange={e => setTgTargetName(e.target.value)}
              />

              <label>Chat ID Telegram (kosongkan = pakai default)</label>
              <div style={{ display: 'flex', gap: '0.5rem', marginTop: '4px' }}>
                <input
                  type="text"
                  placeholder="Auto-detect atau isi manual"
                  value={tgChatId}
                  onChange={e => setTgChatId(e.target.value)}
                  style={{ flex: 1 }}
                />
                <Btn variant="ghost" style={{ whiteSpace: 'nowrap', padding: '0.4rem 0.7rem' }} onClick={detectChatId}>
                  🔍 Detect
                </Btn>
              </div>

              <div className="wallet-box">
                💰 <b>Bug Bounty Wallet:</b><br />
                TPxz1M3uoL7QKMdJbmjdd9wyvVzMWwhNky<br />
                <b>Network: TRON / TRC20 (USDT)</b>
              </div>

              <ButtonRow style={{ marginTop: '0.75rem' }}>
                <Btn
                  variant="telegram"
                  onClick={sendToTelegram}
                  disabled={tgSending}
                >
                  {tgSending ? '⏳ Mengirim...' : `✈ Kirim Laporan (${criticalHigh} Critical/High)`}
                </Btn>
                <Btn variant="ghost" onClick={() => setShowTgPanel(false)}>Batal</Btn>
              </ButtonRow>
            </TgModal>
          )}
        </>
      )}
    </Wrapper>
  );
};

export default AiSecurityReport;
