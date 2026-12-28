import { useMemo } from 'react';
import { Cake, MessageCircle, Bell } from 'lucide-react';
import { ClientRecord } from '../types';
import { addDays, buildWhatsAppUrl, getTodayISO, parseISODate } from '../utils/format';

interface BirthdayBoardProps {
  clients: ClientRecord[];
  ownerName?: string;
  companyName?: string;
  compact?: boolean;
}

interface BirthdayEntry {
  client: ClientRecord;
  age: number | null;
  dayMonth: string;
}

function getMonthDay(iso: string): string {
  if (!iso || iso.length < 10) return '';
  return iso.slice(5, 10); // MM-DD
}

function computeTurningAge(birthIso: string, targetIso: string): number | null {
  if (!birthIso || birthIso.length < 4) return null;
  const birthYear = Number(birthIso.slice(0, 4));
  const targetYear = Number(targetIso.slice(0, 4));
  if (!Number.isFinite(birthYear) || birthYear < 1900 || birthYear > targetYear) return null;
  return targetYear - birthYear;
}

export function BirthdayBoard({
  clients,
  ownerName = 'Marco',
  companyName = 'Hig&lav',
  compact = false,
}: BirthdayBoardProps) {
  const { todayList, tomorrowList } = useMemo(() => {
    const todayISO = getTodayISO();
    const tomorrowISO = addDays(todayISO, 1);
    const todayMD = getMonthDay(todayISO);
    const tomorrowMD = getMonthDay(tomorrowISO);

    const todayDate = parseISODate(todayISO);
    const tomorrowDate = parseISODate(tomorrowISO);
    const todayLabel = `${String(todayDate.getDate()).padStart(2, '0')}/${String(todayDate.getMonth() + 1).padStart(2, '0')}`;
    const tomorrowLabel = `${String(tomorrowDate.getDate()).padStart(2, '0')}/${String(tomorrowDate.getMonth() + 1).padStart(2, '0')}`;

    const tList: BirthdayEntry[] = [];
    const tmList: BirthdayEntry[] = [];

    for (const client of clients) {
      const md = getMonthDay(client.birthDate);
      if (!md) continue;
      if (md === todayMD) {
        tList.push({
          client,
          age: computeTurningAge(client.birthDate, todayISO),
          dayMonth: todayLabel,
        });
      } else if (md === tomorrowMD) {
        tmList.push({
          client,
          age: computeTurningAge(client.birthDate, tomorrowISO),
          dayMonth: tomorrowLabel,
        });
      }
    }

    tList.sort((a, b) => a.client.name.localeCompare(b.client.name));
    tmList.sort((a, b) => a.client.name.localeCompare(b.client.name));

    return { todayList: tList, tomorrowList: tmList };
  }, [clients]);

  if (compact && todayList.length === 0 && tomorrowList.length === 0) {
    return null;
  }

  return (
    <section className="space-y-4">
      {!compact && (
        <div>
          <h2 className="text-xl sm:text-2xl font-bold title-cyan flex items-center gap-2">
            <Cake className="w-5 h-5" />
            Mural de Aniversariantes
          </h2>
          <p className="text-sm subtitle-green mt-0.5">
            Avisos exclusivos para o administrador: aniversariantes do dia e de amanhã
          </p>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Aniversariantes de Hoje */}
        <article className="app-surface rounded-3xl p-5 space-y-3 border border-[#02AAFE]/30">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-extrabold title-cyan flex items-center gap-2">
              <Cake className="w-4 h-4 shrink-0" />
              Aniversariantes de Hoje
            </h3>
            <span className="text-xs font-bold tabular subtitle-green">
              {todayList.length} {todayList.length === 1 ? 'cliente' : 'clientes'}
            </span>
          </div>

          {todayList.length === 0 ? (
            <p className="text-sm text-subtle">Nenhum cliente faz aniversário hoje.</p>
          ) : (
            <div className="space-y-2.5">
              {todayList.map(({ client, age, dayMonth }) => (
                <div
                  key={client.id}
                  className="p-3 rounded-2xl bg-[#02AAFE]/10 border border-[#02AAFE]/20 flex flex-wrap items-center justify-between gap-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-body truncate">{client.name}</p>
                    <p className="text-xs text-subtle tabular">
                      Hoje ({dayMonth}){age !== null ? ` · ${age} anos` : ''}
                    </p>
                  </div>
                  <a
                    href={buildWhatsAppUrl(
                      client.phone,
                      `Olá ${client.name}! 🎉 Feliz aniversário! Desejamos muita saúde, paz e felicidades. Um grande abraço de ${ownerName} — ${companyName}!`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[38px] px-3 rounded-xl bg-[#22C55E] hover:bg-[#16A34A] text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    Dar parabéns
                  </a>
                </div>
              ))}
            </div>
          )}
        </article>

        {/* Aniversariantes de Amanhã (1 dia antes) */}
        <article className="app-surface rounded-3xl p-5 space-y-3 border border-amber-500/30">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-extrabold text-amber-400 flex items-center gap-2">
              <Bell className="w-4 h-4 shrink-0" />
              Aviso: Amanhã (1 dia antes)
            </h3>
            <span className="text-xs font-bold tabular text-subtle">
              {tomorrowList.length} {tomorrowList.length === 1 ? 'cliente' : 'clientes'}
            </span>
          </div>

          {tomorrowList.length === 0 ? (
            <p className="text-sm text-subtle">Nenhum cliente faz aniversário amanhã.</p>
          ) : (
            <div className="space-y-2.5">
              {tomorrowList.map(({ client, age, dayMonth }) => (
                <div
                  key={client.id}
                  className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex flex-wrap items-center justify-between gap-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-body truncate">{client.name}</p>
                    <p className="text-xs text-subtle tabular">
                      Amanhã ({dayMonth}){age !== null ? ` · completa ${age} anos` : ''}
                    </p>
                  </div>
                  <a
                    href={buildWhatsAppUrl(
                      client.phone,
                      `Olá ${client.name}! Passando para desejar um excelente dia! Estamos por aqui na ${companyName} sempre que precisar.`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[38px] px-3 rounded-xl bg-slate-500/15 hover:bg-slate-500/25 text-body text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                  >
                    <MessageCircle className="w-3.5 h-3.5 subtitle-green" />
                    WhatsApp
                  </a>
                </div>
              ))}
            </div>
          )}
        </article>
      </div>
    </section>
  );
}
