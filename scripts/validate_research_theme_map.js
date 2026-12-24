#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const root = path.resolve(__dirname, '..');
const {execFileSync} = require('child_process');
const dataPath = path.join(root, '_data', 'research_theme_scores.json');
const configPath = path.join(root, 'scripts', 'research_theme_concepts.json');
const publications = fs.readFileSync(path.join(root, '_data', 'publications.yml'), 'utf8');
const data = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
const configBytes = fs.readFileSync(configPath);
const config = JSON.parse(configBytes);
const fail = message => { throw new Error(message); };
const paperOrder = data.metadata.paper_order;
const themes = data.concepts.filter(concept => concept.kind === 'theme');
const keywords = data.concepts.filter(concept => concept.kind === 'keyword');

if (data.sources.length !== config.papers.length || paperOrder.length !== config.papers.length) {
  fail(`Expected ${config.papers.length} paper sources.`);
}
if (themes.length !== 14) fail('Expected 14 main themes.');
if (keywords.length !== 22) fail('Expected 22 secondary keywords.');
if (data.metadata.families.length !== 6) fail('Expected six research families.');
const configHash = crypto.createHash('sha256').update(configBytes).digest('hex');
if (configHash !== data.metadata.concept_config_sha256) fail('Concept config hash is stale.');
data.concepts.forEach(concept => {
  if (!concept.lines?.length || concept.lines.length > 2) fail(`Invalid label lines: ${concept.label}`);
  const scores = paperOrder.map(id => concept.paper_scores[id]);
  if (scores.some(score => !Number.isFinite(score))) fail(`Missing paper score: ${concept.label}`);
  if (Math.abs(Math.max(...scores) - 1) > 1e-6) fail(`Paper scores are not normalized: ${concept.label}`);
  const familyTotal = Object.values(concept.family_weights).reduce((sum, value) => sum + value, 0);
  if (Math.abs(familyTotal - 1) > 1e-5) fail(`Family weights do not sum to one: ${concept.label}`);
});
// A theme must always resolve to exactly one publication card per paper.
const cardIds = [...publications.matchAll(/^\s*corpus_id:\s*(\S+)\s*$/gm)].map(m => m[1]);
const expected = new Set(paperOrder);
if (new Set(cardIds).size !== cardIds.length) fail('Duplicate publication corpus_id.');
if (cardIds.length !== expected.size || cardIds.some(id => !expected.has(id))) {
  fail('Publication corpus_id values must match the research corpus.');
}
if (data.sources.some((p,i) => p.id !== paperOrder[i] || !Number.isFinite(p.year))) {
  fail('Invalid source identity, order or year.');
}

for (const name of ['research-theme-map.js', 'topic-papers.js']) {
  const input = fs.readFileSync(path.join(root, 'assets', 'js', name));
  execFileSync(process.execPath, ['--input-type=module', '--check'], {input});
}

// Optionally verify the production Jekyll output, including Liquid serialization.
if (process.argv[2]) {
  const html = fs.readFileSync(process.argv[2], 'utf8');
  // Production HTML compression can collapse line breaks in inline scripts.
  // Parse the rendered scripts without executing them.
  const {Script} = require('node:vm');
  for (const [, attrs, body] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (!body.trim() || /\btype\s*=/.test(attrs) && !/javascript/i.test(attrs)) continue;
    new Script(body, {filename: process.argv[2]});
  }
  const payload = html.split('id="research-keyword-previews"')[1]?.match(/<script type="application\/json">([\s\S]*?)<\/script>/);
  if (!payload) fail('Missing research map JSON.');
  const rendered = JSON.parse(payload[1]);
  const assert = require('node:assert/strict');
  assert.deepEqual(rendered.families, data.metadata.families);
  assert.deepEqual(rendered.papers, data.sources.map(({id,year}) => ({id,year})));
  assert.deepEqual(rendered.concepts, data.concepts.map(concept => {
    const {label, lines, kind, family = null, family_weights, prevalence} = concept;
    const field = kind === 'theme' ? 'paper_scores' : 'theme_similarities';
    return {label, lines, kind, family, family_weights, prevalence, [field]: concept[field]};
  }));
  assert.deepEqual([...html.matchAll(/data-paper-id="([^"]*)"/g)].map(m=>m[1]).sort(), cardIds.sort());
}
console.log(`Validated both modules, ${cardIds.length} papers, ${themes.length} themes, ${keywords.length} keywords, and ${data.metadata.families.length} family mixtures.`);
