import type { CSSProperties } from "react";

const brand = "#ff4b23";

// Les styles de base restent en ligne pour les messageries qui retirent le <head>.
export const styles = {
  page: {
    margin: 0,
    padding: "36px 12px",
    backgroundColor: "#f4f4f2",
    fontFamily: 'Inter, -apple-system, "Segoe UI", Arial, sans-serif',
  },
  card: {
    maxWidth: "560px",
    backgroundColor: "#ffffff",
    border: "1px solid #e2e2de",
    borderRadius: "8px",
  },
  banner: {
    width: "100%",
    height: "auto",
    maxHeight: "144px",
    borderRadius: "7px 7px 0 0",
    backgroundColor: "#141413",
    color: "#faf9f7",
    fontSize: "24px",
    fontWeight: 800,
    lineHeight: "56px",
    textAlign: "center",
  },
  content: { padding: "32px" },
  title: {
    margin: 0,
    fontFamily: 'Anton, Impact, "Arial Narrow", "Arial Black", Arial, sans-serif',
    fontSize: "40px",
    lineHeight: "110%",
    fontWeight: 700,
    fontSynthesis: "none",
    letterSpacing: "-0.015em",
    textTransform: "uppercase",
    textShadow: "1px 2px #1414132b",
    color: "#141413",
  },
  punctuation: { color: brand },
  description: { margin: "14px 0 24px", fontSize: "16px", lineHeight: "25px", color: "#141413" },
  action: {
    backgroundColor: brand,
    color: "#121211",
    border: "1px solid #121211",
    borderRadius: "5px",
    boxShadow: "3px 3px 0 #141413",
    fontSize: "15px",
    fontWeight: 700,
    padding: "14px 20px",
    textAlign: "center",
    textDecoration: "none",
  },
  arrow: { fontSize: "20px", lineHeight: "16px" },
  expiry: { margin: "16px 0 0", fontSize: "14px", lineHeight: "21px", color: "#64645f" },
  divider: { margin: "24px 0 20px", borderTop: "1px solid #e2e2de" },
  notice: { margin: 0, fontSize: "14px", lineHeight: "21px", color: "#64645f" },
} satisfies Record<string, CSSProperties>;

export const emailCss = `
  @media only screen and (max-width: 520px) {
    .page > table > tbody > tr > td { padding: 18px 12px !important; }
    .content { padding: 24px 20px !important; }
    .title { font-size: 32px !important; }
    .series-cover, .chapter-details { display: block !important; width: 100% !important; text-align: center !important; }
    .series-cover img { width: 100% !important; max-width: 240px !important; margin: 0 auto 20px !important; }
    .action { display: block !important; padding: 14px 8px !important; font-size: 14px !important; }
  }
  @media (prefers-color-scheme: dark) {
    .page, .page > table > tbody > tr > td { background-color: #121211 !important; }
    .card { background-color: #1d1d1c !important; border-color: #383836 !important; }
    .title, .description { color: #faf9f7 !important; }
    .title { text-shadow: 1px 2px #faf9f72b !important; }
    .action { box-shadow: 3px 3px 0 #faf9f7 !important; }
    .muted { color: #bdbdb7 !important; }
    .divider { border-color: #383836 !important; }
  }
`;
