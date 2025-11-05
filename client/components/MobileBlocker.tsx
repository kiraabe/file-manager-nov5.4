import { useEffect, useState } from "react";
import { getBrowserInfo } from "@/utils/browserDetection";

export const MobileBlocker = ({ children }: { children: React.ReactNode }) => {
  const [isMobile, setIsMobile] = useState<boolean | null>(null);

  useEffect(() => {
    // Check device type
    const browserInfo = getBrowserInfo();
    setIsMobile(browserInfo.isMobile || browserInfo.isTablet);
  }, []);

  if (isMobile === null) {
    return <>{children}</>;
  }

  if (isMobile) {
    return (
      <div className="fixed inset-0 bg-gradient-to-br from-slate-900 to-slate-800 flex items-center justify-center z-[9999] overflow-hidden">
        <div className="flex flex-col items-center justify-center max-w-md px-6 py-8">
          {/* Icon */}
          <div className="mb-6">
            <div className="w-20 h-20 bg-slate-700 rounded-full flex items-center justify-center">
              <svg
                className="w-10 h-10 text-slate-300"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={1.5}
                  d="M9.75 17L9 20m0 0l-.75 3M9 20h6m0 0l.75 3m-.75-3l.75-3m0 0h2.25M7 14h10M5 10h14M3.475 2.447c.213-.111.347-.345.347-.601V2a1 1 0 00-1-1H4a3 3 0 00-3 3v4a3 3 0 003 3h15a3 3 0 003-3V5a3 3 0 00-3-3h-.975c-.256 0-.39.134-.601.347M15.75 6.75v2.25m0-3.75v2.25m0-3.75v2.25M4.75 7.75h.008v.008H4.75V7.75zm0 2.5h.008v.008H4.75v-.008zm0 2.5h.008v.008H4.75v-.008zm0 2.5h.008v.008H4.75v-.008zm0 2.5h.008v.008H4.75v-.008zm0 2.5h.008v.008H4.75v-.008z"
                />
              </svg>
            </div>
          </div>

          {/* Heading */}
          <h1 className="text-3xl font-bold text-white text-center mb-4">
            Desktop Only
          </h1>

          {/* Description */}
          <p className="text-slate-300 text-center text-lg mb-2">
            This application is optimized for desktop use only.
          </p>
          <p className="text-slate-400 text-center text-sm mb-8">
            Please access this application using a desktop or laptop computer
            for the best experience.
          </p>

          {/* Footer */}
          <div className="text-slate-500 text-xs text-center">
            Your device type: {getBrowserInfo().deviceType}
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};
