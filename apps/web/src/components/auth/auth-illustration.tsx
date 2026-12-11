import "./auth-illustration.css";

export function AuthIllustration() {
  return (
    <figure className="auth-illustration hidden rounded-[1.25rem] lg:col-start-1 lg:row-start-1 lg:block">
      <div
        role="img"
        aria-label="Dans une ville futuriste, une messagère en manteau orange fait face à un drone de surveillance."
      >
        <div aria-hidden="true">
          <span className="auth-illustration-orbit" />
          <img
            className="auth-illustration-panel auth-illustration-city"
            src="/comic/la-ville-basse.webp"
            width={1078}
            height={430}
            loading="lazy"
            alt=""
          />
          <img
            className="auth-illustration-panel auth-illustration-drone"
            src="/comic/la-sentinelle.webp"
            width={534}
            height={542}
            loading="lazy"
            alt=""
          />
          <img
            className="auth-illustration-panel auth-illustration-messenger"
            src="/comic/le-messager.webp"
            width={534}
            height={542}
            loading="lazy"
            alt=""
          />
          <span className="auth-illustration-spark auth-illustration-spark-large" />
          <span className="auth-illustration-spark auth-illustration-spark-small" />
        </div>
      </div>
      <figcaption className="auth-illustration-caption">
        <cite className="auth-display">La Cité d’Apex</cite>
      </figcaption>
    </figure>
  );
}
