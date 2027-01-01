import Script from "next/script";

const GA_ID = process.env.NEXT_PUBLIC_GA_ID?.trim() ?? "";
const IS_VALID_GA_ID = /^G-[A-Z0-9]+$/i.test(GA_ID);

/**
 * Env-gated Google Analytics 4 snippet.
 * Emits zero scripts when NEXT_PUBLIC_GA_ID is unset or invalid.
 */
export function Analytics() {
  if (!IS_VALID_GA_ID) return null;

  return (
    <>
      <Script
        src={`https://www.googletagmanager.com/gtag/js?id=${GA_ID}`}
        strategy="afterInteractive"
      />
      <Script id="ga4-init" strategy="afterInteractive">
        {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${GA_ID}',{anonymize_ip:true});`}
      </Script>
    </>
  );
}
