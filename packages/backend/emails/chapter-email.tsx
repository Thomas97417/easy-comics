import { Column, Img, Link, Row, Text } from "@react-email/components";
import { renderTrameEmail } from "./layout";
import { styles } from "./styles";

type Chapter = {
  publicationId: string;
  seriesTitle: string;
  hasSeriesCover: boolean;
  title: string;
  chapter: number;
  creator: string;
};

const linkStyle = { color: "inherit", textDecoration: "underline" };

export function renderChapterEmail(chapter: Chapter, siteUrl: string, convexSite: string, token: string) {
  const { publicationId, seriesTitle, title, creator } = chapter;
  const url = new URL(`/publications/${publicationId}`, siteUrl).href;
  const cover = chapter.hasSeriesCover && new URL(`/email/cover?id=${publicationId}`, convexSite).href;
  const unsubscribe = new URL(`/desabonnement?token=${token}`, siteUrl).href;
  const label = `Chapitre ${chapter.chapter}`;
  return renderTrameEmail({
    subject: `${seriesTitle} · Le chapitre ${chapter.chapter} est disponible sur Trame`.replace(/[\r\n]+/g, " "),
    preview: `${label} · ${title}, par ${creator}. Bonne lecture !`,
    banner: "train.jpg",
    title: "Nouveau chapitre",
    punctuation: " !",
    description: (action) => (
      <Row style={{ tableLayout: "fixed", margin: "22px 0 0" }}>
        {cover && (
          <Column className="series-cover" width="47%" valign="middle">
            <Link href={url} data-skip-in-text="true">
              <Img
                src={cover} alt={`Couverture de la série ${seriesTitle}`} width="208"
                style={{ width: "90%", maxWidth: "208px", height: "auto", maxHeight: "360px", objectFit: "contain", borderRadius: "6px" }}
              />
            </Link>
          </Column>
        )}
        <Column className="chapter-details" valign="middle" style={{ overflowWrap: "anywhere", wordBreak: "break-word" }}>
          <Text className="description" style={{ ...styles.description, margin: 0, fontSize: "23px", lineHeight: "28px", fontWeight: 800 }}>
            {seriesTitle}
          </Text>
          <Text className="description" style={{ ...styles.description, margin: "8px 0 5px" }}>{label} · {title}</Text>
          <Text className="muted" style={{ ...styles.notice, margin: "0 0 20px" }}>Par {creator}</Text>
          {action}
        </Column>
      </Row>
    ),
    action: "Lire le chapitre",
    notice: (
      <>
        Vous avez activé les alertes par e-mail pour « <span style={{ overflowWrap: "anywhere" }}>{seriesTitle}</span> ».
        <br />
        <Link href={unsubscribe} style={linkStyle}>Me désabonner de cette série</Link>
        {" · "}<Link href={new URL("/notifications?vue=series", siteUrl).href} style={linkStyle}>Gérer mes alertes</Link>
        <br />Trame · TOMAlab · contact@trame.com
      </>
    ),
  }, url, siteUrl);
}
