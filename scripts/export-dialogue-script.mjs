import fs from 'node:fs';
import path from 'node:path';

const levelsDir = path.resolve(process.cwd(), 'src', 'levels');
const files = fs
  .readdirSync(levelsDir)
  .filter((f) => f.endsWith('.json'))
  .sort();

const rows = [];
for (const file of files) {
  const level = JSON.parse(fs.readFileSync(path.join(levelsDir, file), 'utf8'));
  for (const script of level.dialogues ?? []) {
    for (const line of script.lines ?? []) {
      rows.push({
        level: level.id ?? file,
        script: script.id,
        id: line.id,
        speaker: line.speakerName,
        mood: line.mood ?? 'happy',
        audioFile: line.audioUrl ?? `public/audio/vo/${line.id}.mp3`,
        text: line.text,
      });
    }
  }
}

console.log('# BlockMaths Voiceover Recording Script\n');
console.log('| Level | Line ID | Speaker | Mood | Target Audio File | Text |');
console.log('| :--- | :--- | :--- | :--- | :--- | :--- |');
for (const r of rows) {
  const safeText = String(r.text).replace(/\|/g, '\\|');
  console.log(`| ${r.level} | \`${r.id}\` | ${r.speaker} | ${r.mood} | \`${r.audioFile}\` | ${safeText} |`);
}
console.log(`\nTotal lines: ${rows.length}`);
