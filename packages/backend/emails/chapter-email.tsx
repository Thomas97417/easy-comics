import { Column, Img, Link, Row, Text } from "@react-email/components";
import { renderTrameEmail } from "./layout";
import { styles } from "./styles";

type Chapter = {
  publicationId: string;
  seriesTitle: string;
  title: string;
  chapter: number;
  creator: string;
};

const linkStyle = { color: "inherit", textDecoration: "underline" };

export function renderChapterEmail(chapter: Chapter, siteUrl: string, convexSite: string, token: string) {
  const { publicationId, seriesTitle, title, creator } = chapter;
  const url = new URL(`/publications/${publicationId}`, siteUrl).href;
  const cover = new URL(`/email/cover?id=${publicationId}`, convexSite).href;
  const unsubscribe = new URL(`/desabonnement?token=${token}`, siteUrl).href;
  const label = `Chapitre ${chapter.chapter}`;
  return renderTrameEmail({
    subject: `${seriesTitle} · Le chapitre ${chapter.chapter} est disponible sur Trame`.replace(/[\r\n]+/g, " "),
    preview: `${label} · ${title}, par ${creator}. Bonne lecture !`,
    banner: "train.jpg",
    title: "Nouveau chapitre",
    punctuation: " !",
    description: (
      <Row style={{ tableLayout: "fixed", margin: "22px 0 24px" }}>
        <Column width="106" valign="top">
          <Link href={url}>
            <Img src={cover} alt="Couverture" width="90" style={{ width: "90px", maxHeight: "180px", objectFit: "cover", borderRadius: "5px" }} />
          </Link>
        </Column>
        <Column style={{ overflowWrap: "anywhere", wordBreak: "break-word" }}>
          <Text className="description" style={{ ...styles.description, margin: 0, fontSize: "20px", fontWeight: 800 }}>
            {seriesTitle}
          </Text>
          <Text className="description" style={{ ...styles.description, margin: "5px 0" }}>{label} · {title}</Text>
          <Text className="muted" style={styles.notice}>Par {creator}</Text>
        </Column>
      </Row>
    ),
    action: "Lire le chapitre",
    notice: (
      <>
        Vous avez activé les alertes par e-mail pour « <span style={{ overflowWrap: "anywhere" }}>{seriesTitle}</span> ».
        <br />
        <Link href={unsubscribe} style={linkStyle}>Me désabonner de cette série</Link>
        {" · "}<Link href={new URL("/settings", siteUrl).href} style={linkStyle}>Gérer mes alertes</Link>
        <br />Trame · TOMAlab · contact@trame.com
      </>
    ),
  }, url, siteUrl);
}
