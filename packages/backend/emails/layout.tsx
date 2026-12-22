import { Body, Button, Container, Head, Heading, Hr, Html, Img, Preview, Section, Text } from "@react-email/components";
import { render, toPlainText } from "@react-email/render";
import type { ReactNode } from "react";
import { emailCss, styles } from "./styles";

type Message = {
  subject: string;
  preview: string;
  banner: string;
  title: string;
  punctuation: string;
  description: string | ((action: ReactNode) => ReactNode);
  action: string;
  expiry?: string;
  notice: ReactNode;
};

export async function renderTrameEmail(message: Message, url: string, siteUrl: string) {
  const action = (
    <Button className="action" href={url} style={styles.action}>
      {message.action}<span aria-hidden="true" data-skip-in-text="true" style={styles.arrow}> →</span>
    </Button>
  );
  const html = await render(
    <Html lang="fr">
      <Head>
        <title>{message.subject}</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="color-scheme" content="light dark" />
        <style>{emailCss}</style>
      </Head>
      <Preview>{message.preview}</Preview>
      <Body className="page" style={styles.page}>
        <Container className="card" style={styles.card}>
          <Img
            src={new URL(`/email/${message.banner}`, siteUrl).href}
            alt="Trame"
            width="560"
            height="144"
            style={styles.banner}
          />
          <Section className="content" style={styles.content}>
            <Heading className="title" style={styles.title}>
              {message.title}<span style={styles.punctuation}>{message.punctuation}</span>
            </Heading>
            {typeof message.description === "string" ? (
              <>
                <Text className="description" style={styles.description}>{message.description}</Text>
                {action}
              </>
            ) : message.description(action)}
            {message.expiry && <Text className="muted" style={styles.expiry}>{message.expiry}</Text>}
            <Hr className="divider" style={styles.divider} />
            <Text className="muted" style={styles.notice}>{message.notice}</Text>
          </Section>
        </Container>
      </Body>
    </Html>,
  );

  return { subject: message.subject, html, text: toPlainText(html) };
}
