import React, { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import type { Language } from '../types';
import { t } from '../i18n';

export const PWAInstallButton: React.FC<{ lang: Language; variant?: 'light' | 'dark' }> = ({
  lang,
  variant = 'light',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  const btnClasses =
    variant === 'dark'
      ? 'inline-flex items-center gap-2 rounded-lg border border-white/25 bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/20 transition whitespace-nowrap shrink-0 min-h-[40px]'
      : 'inline-flex items-center gap-2 rounded-lg border border-[#092D56]/20 bg-white px-3 py-2 text-xs font-semibold text-[#092D56] hover:bg-slate-50 transition whitespace-nowrap shrink-0 min-h-[40px]';

  if (isInstallable) {
    return (
      <button onClick={install} className={btnClasses} type="button">
        <Download className="h-4 w-4 text-[#F7941D]" />
        <span>{t(lang, 'installApp')}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button onClick={() => setShowIOSGuide(true)} className={btnClasses} type="button">
          <Smartphone className="h-4 w-4 text-[#F7941D]" />
          <span>{t(lang, 'installApp')}</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
            <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-[#092D56]">
                  {lang === 'so' ? 'Ku Shub Ikhlaas App (iPhone / iPad)' : 'Install Ikhlaas App on iOS'}
                </h3>
                <button
                  onClick={() => setShowIOSGuide(false)}
                  className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
                  type="button"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <ol className="mt-3 space-y-2 text-sm text-slate-600">
                <li>1. {lang === 'so' ? 'Riix calaamadda Share ee Safari.' : 'Tap the Share button in Safari toolbar.'}</li>
                <li>2. {lang === 'so' ? 'Dooro "Add to Home Screen".' : 'Scroll down and tap "Add to Home Screen".'}</li>
              </ol>
              <button
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full rounded-lg bg-[#092D56] py-2.5 text-sm font-semibold text-white hover:bg-[#0F3E73]"
                type="button"
              >
                {lang === 'so' ? 'Xir' : 'Close'}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC<{ lang: Language }> = ({ lang }) => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="no-print fixed bottom-20 left-4 z-50 flex items-center gap-2 rounded-lg bg-[#F7941D] px-3 py-2 text-xs font-semibold text-[#092D56] shadow-lg md:bottom-4">
      <WifiOff className="h-4 w-4 shrink-0" />
      <span>{t(lang, 'offlineNotice')}</span>
    </div>
  );
};
