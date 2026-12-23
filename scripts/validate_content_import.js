#!/usr/bin/env node
/* 内容扩充导入校验门禁（纯校验，不写云端、不编造来源）
   用法：node scripts/validate_content_import.js scripts/new_items_20261210.json
         node scripts/validate_content_import.js scripts/new_items_template.json
   规则：每条新增非遗/民俗必须同时带可核对的来源分级、参考书目/来源说明、最后核实日期、
         入选年份/批次、地域与主体字段；任何占位或未核实内容一律拒绝入库。 */
const fs = require('fs');
const path = require('path');

const SOURCE_LEVELS = new Set(['官方名录', '学术文献', '地方志', '媒体报道', '传承人口述', '其他']);
const PLACEHOLDER = /(待补|待核实|待标注|暂缺|示例|样例|xxx+|todo|placeholder|example\.(com|org|net)|your[_-]?)/i;
const H_FIELDS = ['title', 'category', 'level', 'region', 'intro', 'history', 'technique', 'inheritance'];
const C_FIELDS = ['name', 'category', 'region', 'timing', 'intro', 'custom', 'meaning'];

function nonEmpty(v) {
  return typeof v === 'string' ? v.trim() !== '' : (v != null && (!Array.isArray(v) || v.length > 0));
}
function hasPlaceholder(v) {
  if (typeof v !== 'string') return false;
  return PLACEHOLDER.test(v);
}
function validDate(s) {
  if (typeof s !== 'string') return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s.trim());
  if (!m) return false;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  if (d.getFullYear() !== Number(m[1]) || d.getMonth() + 1 !== Number(m[2]) || d.getDate() !== Number(m[3])) return false;
  return d.getTime() <= Date.now();
}

function validateRow(row, i) {
  const problems = [];
  if (!row || typeof row !== 'object') return [`#${i}: 不是对象`];
  const type = row.type || (row.title ? 'heritage' : (row.name ? 'custom' : ''));
  if (!['heritage', 'custom'].includes(type)) return [`#${i}: 必须声明 type=heritage 或 custom`];
  const required = type === 'heritage' ? H_FIELDS : C_FIELDS;
  required.forEach(k => {
    if (!nonEmpty(row[k]) || hasPlaceholder(row[k])) problems.push(`${k} 缺失或为占位内容`);
  });
  if (!nonEmpty(row.province) || hasPlaceholder(row.province)) problems.push('province 缺失或为占位内容');
  if (!SOURCE_LEVELS.has(row.source_level)) problems.push(`source_level 需为 ${[...SOURCE_LEVELS].join('/')} 之一`);
  if (!nonEmpty(row.reference_note) || String(row.reference_note).trim().length < 6 || hasPlaceholder(row.reference_note)) {
    problems.push('reference_note 需给出可核对的官方名录/地方志/文献出处，不得为占位文字');
  }
  if (!validDate(row.last_verified_at)) problems.push('last_verified_at 需为不晚于今日的 YYYY-MM-DD 真实核实日期');
  if (row.updated_at && row.updated_at === row.last_verified_at) problems.push('不得以 updated_at 充当 last_verified_at');
  if (type === 'heritage') {
    if (row.inscribed_year != null && !/^\d{4}$/.test(String(row.inscribed_year))) problems.push('inscribed_year 需为 4 位年份');
    if (row.batch != null && hasPlaceholder(row.batch)) problems.push('batch 为占位内容');
  }
  if (row.tags != null && !(Array.isArray(row.tags) || typeof row.tags === 'string')) problems.push('tags 需为数组或逗号串');
  if (row.status && row.status !== 'published') problems.push('status 仅允许 published');
  return problems.map(p => `#${i} (${type} · ${row.title || row.name || '未命名'}): ${p}`);
}

const file = process.argv[2];
if (!file || file === '--help') {
  console.log('用法：node scripts/validate_content_import.js <待导入JSON文件>');
  console.log('模板：scripts/new_items_template.json（空数组，不预置编造条目）');
  console.log('必填：type, title/name, category, province, region, intro, 主体字段, source_level, reference_note, last_verified_at');
  process.exit(0);
}
const abs = path.resolve(file);
if (!fs.existsSync(abs)) { console.error('文件不存在：' + abs); process.exit(2); }
let rows;
try { rows = JSON.parse(fs.readFileSync(abs, 'utf8')); }
catch (e) { console.error('JSON 解析失败：' + e.message); process.exit(2); }
if (!Array.isArray(rows)) { console.error('顶层必须是数组'); process.exit(2); }

const problems = [];
rows.forEach((r, i) => problems.push(...validateRow(r, i + 1)));
if (rows.length === 0) {
  console.log('PASS 空模板，无待导入条目（不会写入任何数据）');
  process.exit(0);
}
if (problems.length) {
  console.log(`FAIL ${rows.length} 条中检出 ${problems.length} 项问题（拒绝导入）：`);
  problems.forEach(p => console.log('  - ' + p));
  process.exit(1);
}
console.log(`PASS ${rows.length} 条全部通过来源与字段校验，可交管理员复核后入库`);
