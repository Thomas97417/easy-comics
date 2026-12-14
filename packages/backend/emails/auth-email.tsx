import { Body, Button, Container, Head, Heading, Hr, Html, Img, Preview, Section, Text } from "@react-email/components";
import { render, toPlainText } from "@react-email/render";

import { emailCss, styles } from "./styles";

const messages = {
  verify: {
    subject: "Vérifiez votre adresse e-mail sur Trame",
    preview: "Confirmez votre adresse pour accéder à votre compte Trame.",
    banner: "envol.jpg",
    title: "Vérifiez votre adresse",
    punctuation: ".",
    description: "Confirmez que cette adresse e-mail est bien la vôtre pour accéder à votre compte Trame.",
    action: "Vérifier mon adresse",
    notice: "Si vous n’avez pas demandé cette vérification, ignorez cet e-mail.",
  },
  reset: {
    subject: "Réinitialisez votre mot de passe Trame",
    preview: "Votre lien pour choisir un nouveau mot de passe est valable une heure.",
    banner: "train.jpg",
    title: "Mot de passe oublié",
    punctuation: " ?",
    description: "Choisissez un nouveau mot de passe pour retrouver l’accès à votre compte Trame.",
    action: "Changer mon mot de passe",
    notice: "Si vous n’avez pas demandé cette réinitialisation, ignorez cet e-mail. Votre mot de passe restera inchangé.",
  },
};

export async function renderAuthEmail(kind: keyof typeof messages, url: string, siteUrl: string) {
  const message = messages[kind];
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
            <Text className="description" style={styles.description}>{message.description}</Text>
            <Button className="action" href={url} style={styles.action}>
              {message.action}<span aria-hidden="true" data-skip-in-text="true" style={styles.arrow}> →</span>
            </Button>
            <Text className="muted" style={styles.expiry}>Ce lien est valable une heure.</Text>
            <Hr className="divider" style={styles.divider} />
            <Text className="muted" style={styles.notice}>{message.notice}</Text>
          </Section>
        </Container>
      </Body>
    </Html>,
  );

  return { subject: message.subject, html, text: toPlainText(html) };
}
