import { useState } from 'react';
import { Download, MoreVertical, Share, PlusSquare, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Esconde automaticamente quando o usuário já abriu pelo app instalado
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    const result = await install();
    if (result === 'unavailable') {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="min-h-[40px] px-4 rounded-xl bg-white/15 hover:bg-white/25 border border-white/30 backdrop-blur-md text-white font-bold text-xs sm:text-sm flex items-center gap-1.5 transition-colors whitespace-nowrap shadow-md"
      >
        <Download className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
        Instalar App
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl app-surface p-6 space-y-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src="/pwa-192x192.png"
                  alt="Logo Hig&lav"
                  className="w-12 h-12 rounded-2xl bg-white object-contain border app-border shrink-0"
                />
                <div className="min-w-0">
                  <h3 className="text-base font-extrabold title-cyan leading-tight">
                    Instalar Hig&amp;lav
                  </h3>
                  <p className="text-xs text-quiet mt-0.5">
                    Atalho direto na sua tela inicial
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="w-9 h-9 rounded-xl bg-slate-500/10 hover:bg-slate-500/20 flex items-center justify-center shrink-0"
                aria-label="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-3 text-sm text-subtle leading-relaxed">
                <li className="flex items-start gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-[#02AAFE]/15 title-cyan text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                    1
                  </span>
                  <span>
                    No Safari, toque no ícone{' '}
                    <strong className="text-body inline-flex items-center gap-1">
                      <Share className="w-3.5 h-3.5 title-cyan" />
                      Compartilhar
                    </strong>
                    .
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-[#02AAFE]/15 title-cyan text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                    2
                  </span>
                  <span>
                    Role para baixo e toque em{' '}
                    <strong className="text-body inline-flex items-center gap-1">
                      <PlusSquare className="w-3.5 h-3.5 subtitle-green" />
                      Adicionar à Tela de Início
                    </strong>
                    .
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-[#02AAFE]/15 title-cyan text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                    3
                  </span>
                  <span>
                    Confirme em <strong className="text-body">Adicionar</strong> — o atalho{' '}
                    <strong className="title-cyan">Hig&amp;lav</strong> aparecerá com a logo da
                    empresa.
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="space-y-3 text-sm text-subtle leading-relaxed">
                <li className="flex items-start gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-[#02AAFE]/15 title-cyan text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                    1
                  </span>
                  <span>
                    Toque no menu{' '}
                    <strong className="text-body inline-flex items-center gap-0.5">
                      <MoreVertical className="w-3.5 h-3.5 title-cyan" />
                      (três pontinhos)
                    </strong>{' '}
                    do navegador.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-[#02AAFE]/15 title-cyan text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                    2
                  </span>
                  <span>
                    Escolha <strong className="text-body">Instalar aplicativo</strong> ou{' '}
                    <strong className="text-body">Adicionar à tela inicial</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-[#02AAFE]/15 title-cyan text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                    3
                  </span>
                  <span>
                    O atalho <strong className="title-cyan">Hig&amp;lav</strong> ficará salvo com a
                    logo da empresa.
                  </span>
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full min-h-[44px] rounded-2xl bg-[#02AAFE] hover:bg-[#0296e0] text-white font-bold text-sm transition-colors"
            >
              Entendi
            </button>
          </div>
        </div>
      )}
    </>
  );
}
