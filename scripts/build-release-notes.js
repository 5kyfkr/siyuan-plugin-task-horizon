'use strict';

const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const version = String(process.argv[2] || '').trim().replace(/^v/i, '');
const outputPath = path.resolve(process.argv[3] || path.join(root, 'release-notes.md'));

if (!/^\d+\.\d+\.\d+$/.test(version)) {
    throw new Error('Usage: node scripts/build-release-notes.js <version> <output-file>');
}

const plugin = JSON.parse(fs.readFileSync(path.join(root, 'plugin.json'), 'utf8'));
if (String(plugin.version || '').trim() !== version) {
    throw new Error(`Release notes version ${version} does not match plugin.json ${plugin.version}`);
}

const escapeRegExp = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function readVersionSection(file, headingPattern) {
    const source = fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n?/g, '\n');
    const lines = source.split('\n');
    const start = lines.findIndex(line => headingPattern.test(line.trim()));
    if (start < 0) throw new Error(`${file} is missing the ${version} release section`);
    const body = [];
    for (let index = start + 1; index < lines.length; index += 1) {
        const trimmed = lines[index].trim();
        if (trimmed === '<details>' || /^#{1,2}\s/.test(trimmed)) break;
        body.push(lines[index]);
    }
    const text = body.join('\n').trim().replace(/\n{3,}/g, '\n\n');
    if (!text) throw new Error(`${file} has an empty ${version} release section`);
    return text;
}

const escapedVersion = escapeRegExp(version);
const english = readVersionSection(
    'README.md',
    new RegExp(`^##\\s+What's new in\\s+v?${escapedVersion}\\s*$`, 'i'),
);
const chinese = readVersionSection(
    'CHANGELOG.md',
    new RegExp(`^##\\s+v?${escapedVersion}(?:\\s*更新内容)?(?:\\s.*)?$`),
);

fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, `${english}\n\n---\n\n${chinese}\n`, 'utf8');
console.log(`Release notes written to ${outputPath}`);
