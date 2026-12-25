export type ReleaseTime = {
  day?: Date;
  hour?: number;
  minute: number;
};

export function releaseTime(at?: number): ReleaseTime | undefined {
  if (at === undefined) return;
  const day = new Date(at);
  return { day, hour: day.getHours(), minute: day.getMinutes() };
}

export function releaseTimestamp(time?: ReleaseTime) {
  if (!time?.day || time.hour === undefined) return;
  // Conserver l’instant d’origine si l’heure se répète au passage à l’heure d’hiver.
  if (time.day.getHours() === time.hour && time.day.getMinutes() === time.minute) return time.day.getTime();
  const date = new Date(time.day);
  date.setHours(time.hour, time.minute, 0, 0);
  // Une heure inexistante lors du passage à l’heure d’été serait décalée par Date.
  if (date.getHours() !== time.hour || date.getMinutes() !== time.minute) return NaN;
  return date.getTime();
}
