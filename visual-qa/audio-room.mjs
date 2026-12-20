// Render the application scene bus, then repeat with ONLY the virtual
// microphone channels reversed. No speakers, user volume or permissions.
export async function listenToFrame({ camera, variant }) {
  const { world, app, id } = window.frame;
  const { SoundField } = await import("/lib/worlds/acoustics.ts");
  const { SceneSoundstage } = await import("/lib/scene-sound.ts");
  const field = new SoundField();
  field.sample(world);
  const paths = field.paths
    .slice(0, field.count)
    .map(({ pan, gain, tone, distance }) => ({ pan, gain, tone, distance }));
  if (
    paths.length !== (id === "marine" || id === "balance" ? 3 : 2) ||
    paths.some(
      ({ pan, gain, tone, distance }) =>
        !(
          Number.isFinite(distance) &&
          distance >= 0 &&
          Math.abs(pan) <= 0.92 &&
          gain > 0.3 &&
          gain < 1.2 &&
          tone > 0 &&
          tone <= 18100
        ),
    )
  )
    throw Error("Invalid sound field " + JSON.stringify(paths));
  const record = async () => {
    const ctx = new OfflineAudioContext(2, 20480, 48000);
    const tap = ctx.createGain();
    tap.gain.value = 0.33;
    tap.connect(ctx.destination);
    const room = new SceneSoundstage(ctx, tap);
    room.update(id, app.world, false, 1, { camera, variant }, field);
    const rendered = await ctx.startRendering();
    room.dispose();
    return [rendered.getChannelData(0), rendered.getChannelData(1)];
  };
  const a = await record();
  for (const p of field.paths) p.pan *= -1;
  const b = await record();
  const start = 8192;
  let peak = 0,
    delta = 0,
    energy = 0;
  const levels = [];
  for (let j = 0; j < 2; j++) {
    let sum = 0;
    for (let i = start; i < a[j].length; i++) {
      peak = Math.max(peak, Math.abs(a[j][i]), Math.abs(b[j][i]));
      sum += a[j][i] ** 2;
      delta += (a[j][i] - b[j][i]) ** 2;
    }
    levels.push(Math.sqrt(sum / (a[j].length - start)));
    energy += sum;
  }
  const response = Math.sqrt(delta / energy);
  if (!(Math.min(...levels) > 0.00003 && peak > 0 && peak < 0.995 && response > 0.00001))
    throw Error(
      "Weak or unresponsive channels " +
        JSON.stringify({ id, camera, variant, levels, peak, response, paths }),
    );
  return { paths, levels, peak, response };
}
