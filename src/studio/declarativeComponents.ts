/**
 * Strict declarative component schema validator, safe action evaluator,
 * field-descriptor builder, and conservative legacy JS quarantine/recovery.
 *
 * Security invariants:
 * - Zero eval(), new Function(), or dynamic <script> execution.
 * - Unknown properties are rejected (additionalProperties: false equivalent).
 * - Unsafe keys (__proto__, constructor, prototype, etc.) are rejected at every level.
 * - All string lengths, array lengths, nesting depth, numeric bounds, and total byte size are capped.
 * - Legacy JS component recovery ONLY accepts an exact JSON.parse()-able literal defaultData block.
 */

import { sanitizeSafeColor, safeImgSrc } from './sanitize.ts';
import {
  interpolateTemplate,
  type ThemeRole,
  type VisualAction,
  type VisualModel,
  type VisualPart,
  type VisualVariable,
} from './visualBuilder.ts';

export const DECLARATIVE_SCHEMA_VERSION = 1;
export const DECLARATIVE_LIBRARY_FORMAT = 'kinetic-declarative-component-library';
export const DECLARATIVE_LIBRARY_VERSION = 2;
export const LEGACY_LIBRARY_FORMAT = 'kinetic-visual-component-library';

export const DECLARATIVE_LIMITS = Object.freeze({
  maxRecordBytes: 250_000,
  maxElements: 120,
  maxVariables: 40,
  maxActionsPerPart: 10,
  maxTextLen: 4_000,
  maxShortStrLen: 160,
  maxUrlLen: 200_000, // permits compact raster data URLs within maxRecordBytes
  maxNestingDepth: 10,
  maxLegacyBackupBytes: 500_000,
});

export const UNSAFE_KEYS = new Set([
  '__proto__',
  'constructor',
  'prototype',
  '__defineGetter__',
  '__defineSetter__',
  '__lookupGetter__',
  '__lookupSetter__',
]);

export const ALLOWED_PART_TYPES = new Set<VisualPart['type']>([
  'text',
  'button',
  'card',
  'input',
  'slider',
  'badge',
  'image',
  'progress',
  'toggle',
  'shape',
  'divider',
]);

export const ALLOWED_ACTION_TYPES = new Set<VisualAction['type']>([
  'none',
  'show',
  'hide',
  'toggle',
  'set-text',
  'increment',
  'decrement',
  'set-variable',
  'toggle-variable',
  'message',
]);

export const ALLOWED_CONDITIONS = new Set<NonNullable<VisualAction['condition']>>([
  'always',
  'equals',
  'not-equals',
  'greater',
  'less',
  'truthy',
  'falsy',
]);

export const ALLOWED_ALIGNMENTS = new Set<VisualPart['align']>(['left', 'center', 'right']);
export const ALLOWED_SHAPE_KINDS = new Set<NonNullable<VisualPart['shapeKind']>>([
  'rect',
  'rounded',
  'circle',
  'pill',
  'diamond',
]);
export const ALLOWED_ORIENTATIONS = new Set<NonNullable<VisualPart['orientation']>>([
  'horizontal',
  'vertical',
]);
export const ALLOWED_THEME_ROLES = new Set<ThemeRole>([
  '',
  'background',
  'surface',
  'surface-soft',
  'surface-elevated',
  'ink',
  'muted',
  'accent',
  'on-accent',
  'border',
  'border-strong',
  'success',
  'warning',
  'danger',
  'transparent',
]);

const ALLOWED_RECORD_KEYS = new Set([
  'type',
  'name',
  'version',
  'enabled',
  'kind',
  'schemaVersion',
  'installedAt',
  'visualModel',
]);

const ALLOWED_MODEL_KEYS = new Set([
  'name',
  'type',
  'width',
  'height',
  'title',
  'subtitle',
  'variables',
  'elements',
  'version',
]);

const ALLOWED_VAR_KEYS = new Set(['name', 'value']);

const ALLOWED_PART_KEYS = new Set([
  'id',
  'type',
  'x',
  'y',
  'w',
  'h',
  'text',
  'color',
  'bg',
  'border',
  'colorRole',
  'bgRole',
  'borderRole',
  'fontSize',
  'bold',
  'align',
  'radius',
  'borderWidth',
  'placeholder',
  'min',
  'max',
  'value',
  'bind',
  'src',
  'alt',
  'hidden',
  'shapeKind',
  'orientation',
  'groupId',
  'action',
  'actions',
]);

const ALLOWED_ACTION_KEYS = new Set([
  'type',
  'target',
  'variable',
  'amount',
  'value',
  'condition',
  'conditionVariable',
  'conditionValue',
]);

const COMPONENT_TYPE_RE = /^[a-z][a-z0-9-]{1,63}$/;
const VAR_NAME_RE = /^[a-zA-Z_][a-zA-Z0-9_]{0,31}$/;
const PART_ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;

export interface DeclarativeComponentRecord {
  type: string;
  name: string;
  version: number;
  enabled: boolean;
  kind: 'declarative';
  schemaVersion: 1;
  installedAt: string;
  visualModel: VisualModel;
}

export interface LegacyQuarantineRecord {
  type: string;
  name: string;
  version: number;
  enabled: false;
  kind: 'legacy-disabled';
  installedAt: string;
  legacySource: string;
  recoverable: boolean;
  recoveredModel?: VisualModel;
  reason: string;
}

export type ComponentLibraryRecord = DeclarativeComponentRecord | LegacyQuarantineRecord;

export type ValidationResult<T> = { ok: true; value: T } | { ok: false; error: string };

export interface DeclarativeFieldDescriptor {
  section: string;
  path: string;
  shortLabel: string;
  label: string;
  type: 'text' | 'textarea' | 'number' | 'checkbox';
  overrideKey: string;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
}

function checkSafeTree(value: unknown, depth = 0): ValidationResult<true> {
  if (depth > DECLARATIVE_LIMITS.maxNestingDepth) {
    return { ok: false, error: `Nesting depth exceeds limit (${DECLARATIVE_LIMITS.maxNestingDepth}).` };
  }
  if (value === null || typeof value === 'string' || typeof value === 'boolean') {
    return { ok: true, value: true };
  }
  if (typeof value === 'number') {
    return Number.isFinite(value)
      ? { ok: true, value: true }
      : { ok: false, error: 'Non-finite number rejected.' };
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      const r = checkSafeTree(value[i], depth + 1);
      if (!r.ok) return r;
    }
    return { ok: true, value: true };
  }
  if (isPlainObject(value)) {
    // getOwnPropertyNames catches literal own "__proto__" properties from JSON.parse.
    const keys = Object.getOwnPropertyNames(value);
    for (const k of keys) {
      if (UNSAFE_KEYS.has(k)) {
        return { ok: false, error: `Unsafe property name "${k}" rejected.` };
      }
      const r = checkSafeTree(value[k], depth + 1);
      if (!r.ok) return r;
    }
    return { ok: true, value: true };
  }
  return { ok: false, error: 'Unsupported value type in component definition.' };
}

function rejectUnknownKeys(obj: Record<string, unknown>, allowed: Set<string>, ctx: string): ValidationResult<true> {
  const keys = Object.getOwnPropertyNames(obj);
  for (const k of keys) {
    if (UNSAFE_KEYS.has(k)) {
      return { ok: false, error: `Unsafe property "${k}" rejected in ${ctx}.` };
    }
    if (!allowed.has(k)) {
      return { ok: false, error: `Unknown property "${k}" rejected in ${ctx}.` };
    }
  }
  return { ok: true, value: true };
}

function checkByteSize(obj: unknown, maxBytes: number): boolean {
  try {
    const json = JSON.stringify(obj);
    return json.length <= maxBytes;
  } catch {
    return false;
  }
}

function checkSafeColorOrEmpty(raw: unknown, field: string): ValidationResult<string> {
  if (raw === undefined || raw === null || raw === '') return { ok: true, value: '' };
  if (typeof raw !== 'string') return { ok: false, error: `${field} must be a string color.` };
  const s = raw.trim();
  if (!s) return { ok: true, value: '' };
  if (s.toLowerCase() === 'transparent') return { ok: true, value: 'transparent' };
  const clean = sanitizeSafeColor(s);
  if (!clean) return { ok: false, error: `${field} contains an invalid color value.` };
  return { ok: true, value: clean };
}

function checkBoundedNumber(raw: unknown, min: number, max: number, field: string, fallback?: number): ValidationResult<number> {
  if (raw === undefined && fallback !== undefined) return { ok: true, value: fallback };
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    return { ok: false, error: `${field} must be a finite number.` };
  }
  if (raw < min || raw > max) {
    return { ok: false, error: `${field} must be between ${min} and ${max}.` };
  }
  return { ok: true, value: raw };
}

function checkString(raw: unknown, maxLen: number, field: string, fallback?: string): ValidationResult<string> {
  if (raw === undefined && fallback !== undefined) return { ok: true, value: fallback };
  if (typeof raw !== 'string') return { ok: false, error: `${field} must be a string.` };
  if (raw.length > maxLen) return { ok: false, error: `${field} exceeds maximum length (${maxLen}).` };
  return { ok: true, value: raw };
}

export function validateAction(raw: unknown): ValidationResult<VisualAction> {
  if (!isPlainObject(raw)) return { ok: false, error: 'Action must be a plain object.' };
  const keyCheck = rejectUnknownKeys(raw, ALLOWED_ACTION_KEYS, 'action');
  if (!keyCheck.ok) return keyCheck;

  const type = (raw.type === undefined ? 'none' : raw.type) as VisualAction['type'];
  if (typeof type !== 'string' || !ALLOWED_ACTION_TYPES.has(type)) {
    return { ok: false, error: `Unsupported action type "${String(raw.type)}".` };
  }
  const target = checkString(raw.target, 64, 'action.target', '');
  if (!target.ok) return target;
  if (target.value && !PART_ID_RE.test(target.value)) {
    return { ok: false, error: `Invalid action target "${target.value}".` };
  }
  const variable = checkString(raw.variable, 32, 'action.variable', '');
  if (!variable.ok) return variable;
  if (variable.value && (!VAR_NAME_RE.test(variable.value) || UNSAFE_KEYS.has(variable.value))) {
    return { ok: false, error: `Invalid action variable "${variable.value}".` };
  }
  const amount = checkBoundedNumber(raw.amount, -1_000_000, 1_000_000, 'action.amount', 1);
  if (!amount.ok) return amount;

  let value: string | number = '';
  if (raw.value !== undefined && raw.value !== null) {
    if (typeof raw.value === 'string') {
      if (raw.value.length > DECLARATIVE_LIMITS.maxTextLen) {
        return { ok: false, error: 'action.value exceeds maximum length.' };
      }
      value = raw.value;
    } else if (typeof raw.value === 'number' && Number.isFinite(raw.value)) {
      value = raw.value;
    } else {
      return { ok: false, error: 'action.value must be a string or finite number.' };
    }
  }

  const condition = (raw.condition === undefined ? 'always' : raw.condition) as NonNullable<VisualAction['condition']>;
  if (typeof condition !== 'string' || !ALLOWED_CONDITIONS.has(condition)) {
    return { ok: false, error: `Unsupported action condition "${String(raw.condition)}".` };
  }
  const conditionVariable = checkString(raw.conditionVariable, 32, 'action.conditionVariable', '');
  if (!conditionVariable.ok) return conditionVariable;
  if (conditionVariable.value && (!VAR_NAME_RE.test(conditionVariable.value) || UNSAFE_KEYS.has(conditionVariable.value))) {
    return { ok: false, error: `Invalid condition variable "${conditionVariable.value}".` };
  }
  const conditionValue = checkString(raw.conditionValue, DECLARATIVE_LIMITS.maxShortStrLen, 'action.conditionValue', '');
  if (!conditionValue.ok) return conditionValue;

  return {
    ok: true,
    value: {
      type,
      target: target.value,
      variable: variable.value,
      amount: amount.value,
      value,
      condition,
      conditionVariable: conditionVariable.value,
      conditionValue: conditionValue.value,
    },
  };
}

export function validateVariable(raw: unknown): ValidationResult<VisualVariable> {
  if (!isPlainObject(raw)) return { ok: false, error: 'Variable must be a plain object.' };
  const keyCheck = rejectUnknownKeys(raw, ALLOWED_VAR_KEYS, 'variable');
  if (!keyCheck.ok) return keyCheck;
  if (typeof raw.name !== 'string' || !VAR_NAME_RE.test(raw.name) || UNSAFE_KEYS.has(raw.name)) {
    return { ok: false, error: `Invalid variable name "${String(raw.name)}".` };
  }
  const v = raw.value;
  if (typeof v === 'string') {
    if (v.length > DECLARATIVE_LIMITS.maxTextLen) return { ok: false, error: `Variable "${raw.name}" value is too long.` };
  } else if (typeof v === 'number') {
    if (!Number.isFinite(v)) return { ok: false, error: `Variable "${raw.name}" must be finite.` };
  } else if (typeof v !== 'boolean') {
    return { ok: false, error: `Variable "${raw.name}" must be a string, number, or boolean.` };
  }
  return { ok: true, value: { name: raw.name, value: v } };
}

export function validatePart(raw: unknown): ValidationResult<VisualPart> {
  if (!isPlainObject(raw)) return { ok: false, error: 'Part must be a plain object.' };
  const keyCheck = rejectUnknownKeys(raw, ALLOWED_PART_KEYS, 'part');
  if (!keyCheck.ok) return keyCheck;

  if (typeof raw.id !== 'string' || !PART_ID_RE.test(raw.id) || UNSAFE_KEYS.has(raw.id)) {
    return { ok: false, error: `Invalid part id "${String(raw.id)}".` };
  }
  if (typeof raw.type !== 'string' || !ALLOWED_PART_TYPES.has(raw.type as VisualPart['type'])) {
    return { ok: false, error: `Unsupported component part type "${String(raw.type)}".` };
  }

  const x = checkBoundedNumber(raw.x, -2000, 4000, 'part.x');
  if (!x.ok) return x;
  const y = checkBoundedNumber(raw.y, -2000, 4000, 'part.y');
  if (!y.ok) return y;
  const w = checkBoundedNumber(raw.w, 1, 4000, 'part.w');
  if (!w.ok) return w;
  const h = checkBoundedNumber(raw.h, 1, 4000, 'part.h');
  if (!h.ok) return h;

  const text = checkString(raw.text, DECLARATIVE_LIMITS.maxTextLen, 'part.text', '');
  if (!text.ok) return text;
  const color = checkSafeColorOrEmpty(raw.color, 'part.color');
  if (!color.ok) return color;
  const bg = checkSafeColorOrEmpty(raw.bg, 'part.bg');
  if (!bg.ok) return bg;
  const border = checkSafeColorOrEmpty(raw.border, 'part.border');
  if (!border.ok) return border;

  const checkRole = (val: unknown, field: string): ValidationResult<ThemeRole | undefined> => {
    if (val === undefined) return { ok: true, value: undefined };
    if (typeof val !== 'string' || !ALLOWED_THEME_ROLES.has(val as ThemeRole)) {
      return { ok: false, error: `Invalid theme role "${String(val)}" in ${field}.` };
    }
    return { ok: true, value: val as ThemeRole };
  };
  const colorRole = checkRole(raw.colorRole, 'part.colorRole');
  if (!colorRole.ok) return colorRole;
  const bgRole = checkRole(raw.bgRole, 'part.bgRole');
  if (!bgRole.ok) return bgRole;
  const borderRole = checkRole(raw.borderRole, 'part.borderRole');
  if (!borderRole.ok) return borderRole;

  const fontSize = checkBoundedNumber(raw.fontSize, 6, 120, 'part.fontSize', 16);
  if (!fontSize.ok) return fontSize;
  const bold = raw.bold === undefined ? false : Boolean(raw.bold);
  if (raw.bold !== undefined && typeof raw.bold !== 'boolean') {
    return { ok: false, error: 'part.bold must be a boolean.' };
  }
  const align = (raw.align === undefined ? 'center' : raw.align) as VisualPart['align'];
  if (typeof align !== 'string' || !ALLOWED_ALIGNMENTS.has(align)) {
    return { ok: false, error: `Invalid alignment "${String(raw.align)}".` };
  }
  const radius = checkBoundedNumber(raw.radius, 0, 9999, 'part.radius', 0);
  if (!radius.ok) return radius;
  const borderWidth = checkBoundedNumber(raw.borderWidth, 0, 24, 'part.borderWidth', 0);
  if (!borderWidth.ok) return borderWidth;
  const placeholder = checkString(raw.placeholder, DECLARATIVE_LIMITS.maxShortStrLen, 'part.placeholder', '');
  if (!placeholder.ok) return placeholder;
  const min = checkBoundedNumber(raw.min, -1_000_000, 1_000_000, 'part.min', 0);
  if (!min.ok) return min;
  const max = checkBoundedNumber(raw.max, -1_000_000, 1_000_000, 'part.max', 100);
  if (!max.ok) return max;

  let value: string | number | boolean = '';
  if (raw.value !== undefined && raw.value !== null) {
    if (typeof raw.value === 'string') {
      if (raw.value.length > DECLARATIVE_LIMITS.maxTextLen) return { ok: false, error: 'part.value is too long.' };
      value = raw.value;
    } else if (typeof raw.value === 'number' && Number.isFinite(raw.value)) {
      value = raw.value;
    } else if (typeof raw.value === 'boolean') {
      value = raw.value;
    } else {
      return { ok: false, error: 'part.value must be a string, number, or boolean.' };
    }
  }

  const bind = checkString(raw.bind, 32, 'part.bind', '');
  if (!bind.ok) return bind;
  if (bind.value && (!VAR_NAME_RE.test(bind.value) || UNSAFE_KEYS.has(bind.value))) {
    return { ok: false, error: `Invalid variable binding "${bind.value}".` };
  }

  const rawSrc = checkString(raw.src, DECLARATIVE_LIMITS.maxUrlLen, 'part.src', '');
  if (!rawSrc.ok) return rawSrc;
  let cleanSrc = '';
  if (rawSrc.value.trim()) {
    cleanSrc = safeImgSrc(rawSrc.value);
    if (!cleanSrc) {
      return { ok: false, error: 'part.src must be an HTTPS/HTTP image URL or raster PNG/JPEG/GIF/WebP data URL.' };
    }
  }

  const alt = checkString(raw.alt, DECLARATIVE_LIMITS.maxShortStrLen, 'part.alt', '');
  if (!alt.ok) return alt;
  const hidden = raw.hidden === undefined ? false : raw.hidden;
  if (typeof hidden !== 'boolean') return { ok: false, error: 'part.hidden must be a boolean.' };

  const out: VisualPart = {
    id: raw.id,
    type: raw.type as VisualPart['type'],
    x: x.value,
    y: y.value,
    w: w.value,
    h: h.value,
    text: text.value,
    color: color.value,
    bg: bg.value,
    border: border.value,
    ...(colorRole.value !== undefined ? { colorRole: colorRole.value } : {}),
    ...(bgRole.value !== undefined ? { bgRole: bgRole.value } : {}),
    ...(borderRole.value !== undefined ? { borderRole: borderRole.value } : {}),
    fontSize: fontSize.value,
    bold,
    align,
    radius: radius.value,
    borderWidth: borderWidth.value,
    placeholder: placeholder.value,
    min: min.value,
    max: max.value,
    value,
    bind: bind.value,
    src: cleanSrc,
    alt: alt.value,
    hidden,
  };

  if (raw.shapeKind !== undefined) {
    if (typeof raw.shapeKind !== 'string' || !ALLOWED_SHAPE_KINDS.has(raw.shapeKind as NonNullable<VisualPart['shapeKind']>)) {
      return { ok: false, error: `Invalid shapeKind "${String(raw.shapeKind)}".` };
    }
    out.shapeKind = raw.shapeKind as NonNullable<VisualPart['shapeKind']>;
  }
  if (raw.orientation !== undefined) {
    if (typeof raw.orientation !== 'string' || !ALLOWED_ORIENTATIONS.has(raw.orientation as NonNullable<VisualPart['orientation']>)) {
      return { ok: false, error: `Invalid orientation "${String(raw.orientation)}".` };
    }
    out.orientation = raw.orientation as NonNullable<VisualPart['orientation']>;
  }
  if (raw.groupId !== undefined && raw.groupId !== '') {
    if (typeof raw.groupId !== 'string' || !PART_ID_RE.test(raw.groupId) || UNSAFE_KEYS.has(raw.groupId)) {
      return { ok: false, error: `Invalid groupId "${String(raw.groupId)}".` };
    }
    out.groupId = raw.groupId;
  }

  if (raw.action !== undefined) {
    const act = validateAction(raw.action);
    if (!act.ok) return act;
    out.action = act.value;
  }
  if (raw.actions !== undefined) {
    if (!Array.isArray(raw.actions)) return { ok: false, error: 'part.actions must be an array.' };
    if (raw.actions.length > DECLARATIVE_LIMITS.maxActionsPerPart) {
      return { ok: false, error: `part.actions exceeds maximum (${DECLARATIVE_LIMITS.maxActionsPerPart}).` };
    }
    const acts: VisualAction[] = [];
    for (const item of raw.actions) {
      const a = validateAction(item);
      if (!a.ok) return a;
      acts.push(a.value);
    }
    out.actions = acts;
  }

  return { ok: true, value: out };
}

export function validateDeclarativeVisualModel(
  raw: unknown,
  opts: { requireType?: boolean; defaultType?: string } = {},
): ValidationResult<VisualModel> {
  const safeTree = checkSafeTree(raw);
  if (!safeTree.ok) return safeTree;
  if (!isPlainObject(raw)) return { ok: false, error: 'Component model must be a plain object.' };
  const keyCheck = rejectUnknownKeys(raw, ALLOWED_MODEL_KEYS, 'visualModel');
  if (!keyCheck.ok) return keyCheck;
  if (!checkByteSize(raw, DECLARATIVE_LIMITS.maxRecordBytes)) {
    return { ok: false, error: `Component exceeds ${Math.round(DECLARATIVE_LIMITS.maxRecordBytes / 1000)} KB limit.` };
  }

  const name = checkString(raw.name, DECLARATIVE_LIMITS.maxShortStrLen, 'name', 'Custom Block');
  if (!name.ok) return name;
  const rawType = raw.type !== undefined ? raw.type : opts.defaultType;
  let type = '';
  if (rawType !== undefined && rawType !== '') {
    if (typeof rawType !== 'string' || !COMPONENT_TYPE_RE.test(rawType)) {
      return { ok: false, error: `Invalid component type "${String(rawType)}".` };
    }
    type = rawType;
  } else if (opts.requireType) {
    return { ok: false, error: 'Component type is required.' };
  }

  const width = checkBoundedNumber(raw.width, 240, 1280, 'width', 800);
  if (!width.ok) return width;
  const height = checkBoundedNumber(raw.height, 160, 720, 'height', 450);
  if (!height.ok) return height;
  const title = checkString(raw.title, DECLARATIVE_LIMITS.maxShortStrLen, 'title', '');
  if (!title.ok) return title;
  const subtitle = checkString(raw.subtitle, DECLARATIVE_LIMITS.maxTextLen, 'subtitle', '');
  if (!subtitle.ok) return subtitle;
  const version = checkBoundedNumber(raw.version, 1, 10_000, 'version', 1);
  if (!version.ok) return version;

  if (!Array.isArray(raw.variables)) return { ok: false, error: 'variables must be an array.' };
  if (raw.variables.length > DECLARATIVE_LIMITS.maxVariables) {
    return { ok: false, error: `Component has too many variables (max ${DECLARATIVE_LIMITS.maxVariables}).` };
  }
  const variables: VisualVariable[] = [];
  const varNames = new Set<string>();
  for (const item of raw.variables) {
    const vr = validateVariable(item);
    if (!vr.ok) return vr;
    if (varNames.has(vr.value.name)) return { ok: false, error: `Duplicate variable "${vr.value.name}".` };
    varNames.add(vr.value.name);
    variables.push(vr.value);
  }

  if (!Array.isArray(raw.elements)) return { ok: false, error: 'elements must be an array.' };
  if (raw.elements.length > DECLARATIVE_LIMITS.maxElements) {
    return { ok: false, error: `Component has too many parts (max ${DECLARATIVE_LIMITS.maxElements}).` };
  }
  const elements: VisualPart[] = [];
  const partIds = new Set<string>();
  for (const item of raw.elements) {
    const pr = validatePart(item);
    if (!pr.ok) return pr;
    if (partIds.has(pr.value.id)) return { ok: false, error: `Duplicate part id "${pr.value.id}".` };
    partIds.add(pr.value.id);
    elements.push(pr.value);
  }

  // Verify cross-references only point to declared parts/variables.
  for (const part of elements) {
    if (part.bind && !varNames.has(part.bind)) {
      return { ok: false, error: `Part "${part.id}" binds to unknown variable "${part.bind}".` };
    }
    const acts = part.actions || (part.action ? [part.action] : []);
    for (const act of acts) {
      if (['show', 'hide', 'toggle', 'set-text'].includes(act.type) && act.target && !partIds.has(act.target)) {
        return { ok: false, error: `Action on "${part.id}" targets unknown part "${act.target}".` };
      }
      if (['increment', 'decrement', 'set-variable', 'toggle-variable'].includes(act.type) && act.variable && !varNames.has(act.variable)) {
        return { ok: false, error: `Action on "${part.id}" references unknown variable "${act.variable}".` };
      }
      if (act.condition && act.condition !== 'always' && act.conditionVariable && !varNames.has(act.conditionVariable)) {
        return { ok: false, error: `Condition on "${part.id}" references unknown variable "${act.conditionVariable}".` };
      }
    }
  }

  return {
    ok: true,
    value: {
      name: name.value,
      type,
      width: Math.round(width.value),
      height: Math.round(height.value),
      title: title.value,
      subtitle: subtitle.value,
      variables,
      elements,
      version: Math.floor(version.value),
    },
  };
}

export function validateDeclarativeRecord(raw: unknown): ValidationResult<DeclarativeComponentRecord> {
  const safeTree = checkSafeTree(raw);
  if (!safeTree.ok) return safeTree;
  if (!isPlainObject(raw)) return { ok: false, error: 'Component record must be a plain object.' };
  const keyCheck = rejectUnknownKeys(raw, ALLOWED_RECORD_KEYS, 'component record');
  if (!keyCheck.ok) return keyCheck;
  if (!checkByteSize(raw, DECLARATIVE_LIMITS.maxRecordBytes)) {
    return { ok: false, error: `Component record exceeds ${Math.round(DECLARATIVE_LIMITS.maxRecordBytes / 1000)} KB limit.` };
  }
  if (raw.kind !== 'declarative') return { ok: false, error: 'Component record kind must be "declarative".' };
  if (raw.schemaVersion !== DECLARATIVE_SCHEMA_VERSION) {
    return { ok: false, error: `Unsupported component schemaVersion "${String(raw.schemaVersion)}".` };
  }
  if (typeof raw.type !== 'string' || !COMPONENT_TYPE_RE.test(raw.type)) {
    return { ok: false, error: `Invalid component type "${String(raw.type)}".` };
  }
  const name = checkString(raw.name, DECLARATIVE_LIMITS.maxShortStrLen, 'name');
  if (!name.ok || !name.value.trim()) return { ok: false, error: 'Component name is required.' };
  const version = checkBoundedNumber(raw.version, 1, 10_000, 'version', 1);
  if (!version.ok) return version;
  const enabled = raw.enabled === undefined ? true : raw.enabled;
  if (typeof enabled !== 'boolean') return { ok: false, error: 'enabled must be a boolean.' };
  const installedAt = checkString(raw.installedAt, 64, 'installedAt', new Date().toISOString());
  if (!installedAt.ok) return installedAt;

  const modelCheck = validateDeclarativeVisualModel(raw.visualModel, { defaultType: raw.type });
  if (!modelCheck.ok) return modelCheck;
  const model = { ...modelCheck.value, type: raw.type };

  return {
    ok: true,
    value: {
      type: raw.type,
      name: name.value.trim(),
      version: Math.floor(version.value),
      enabled,
      kind: 'declarative',
      schemaVersion: 1,
      installedAt: installedAt.value,
      visualModel: model,
    },
  };
}

/**
 * Conservative static recovery for legacy Kinetic Visual Builder JS bundles.
 * Never evaluates, executes, or parses arbitrary JS. Accepts ONLY the exact
 * JSON.parse()-able literal emitted by prior versions of sourceForModel().
 */
export function tryRecoverLegacyVisualModel(
  legacySource: unknown,
  fallbackType = '',
): { ok: true; model: VisualModel } | { ok: false; reason: string } {
  if (typeof legacySource !== 'string' || !legacySource.trim()) {
    return { ok: false, reason: 'Legacy source is empty.' };
  }
  if (legacySource.length > DECLARATIVE_LIMITS.maxLegacyBackupBytes) {
    return { ok: false, reason: 'Legacy source exceeds safe inspection size limit.' };
  }

  // Only match the exact literal output produced by the legacy Visual Builder:
  // defaultData: () => ({...}),\n    fields:
  const marker = /defaultData\s*:\s*\(\s*\)\s*=>\s*\(\s*(\{[\s\S]*\})\s*\)\s*,\s*\r?\n?\s*fields\s*:/;
  const match = legacySource.match(marker);
  if (!match) {
    return {
      ok: false,
      reason: 'Does not match a known literal Visual Builder template. Download the backup and rebuild it visually.',
    };
  }

  let parsed: unknown;
  try {
    // Undo only the exact `<` -> `\u003c` escape applied by JSON serialization if present; JSON.parse handles \u003c natively.
    parsed = JSON.parse(match[1]);
  } catch {
    return {
      ok: false,
      reason: 'Legacy component payload is not strict JSON. Download the backup and rebuild it visually.',
    };
  }

  const typeMatch = legacySource.match(/\btype\s*:\s*("(?:visual-[a-z0-9-]{1,63})")/);
  let detectedType = fallbackType;
  if (typeMatch) {
    try {
      const parsedType = JSON.parse(typeMatch[1]);
      if (typeof parsedType === 'string' && COMPONENT_TYPE_RE.test(parsedType)) detectedType = parsedType;
    } catch {
      // ignore invalid literal
    }
  }

  const validated = validateDeclarativeVisualModel(parsed, { defaultType: detectedType });
  if (!validated.ok) {
    return {
      ok: false,
      reason: `Legacy layout did not pass strict validation (${validated.error}). Download the backup and rebuild it visually.`,
    };
  }
  return { ok: true, model: validated.value };
}

export function quarantineLegacyRecord(raw: Record<string, unknown>): LegacyQuarantineRecord | null {
  const rawType = typeof raw.type === 'string' && COMPONENT_TYPE_RE.test(raw.type) ? raw.type : '';
  if (!rawType) return null;
  const rawSource =
    typeof raw.legacySource === 'string'
      ? raw.legacySource
      : typeof raw.source === 'string'
        ? raw.source
        : '';
  const safeName =
    typeof raw.name === 'string' && raw.name.trim()
      ? raw.name.trim().slice(0, DECLARATIVE_LIMITS.maxShortStrLen)
      : rawType;
  const version =
    typeof raw.version === 'number' && Number.isFinite(raw.version) && raw.version >= 1
      ? Math.floor(Math.min(10_000, raw.version))
      : 1;
  const installedAt = typeof raw.installedAt === 'string' ? raw.installedAt.slice(0, 64) : new Date().toISOString();
  const cappedSource = rawSource.slice(0, DECLARATIVE_LIMITS.maxLegacyBackupBytes);

  // If the legacy record already carries a valid declarative visualModel, prefer that directly without touching JS.
  if (raw.visualModel !== undefined) {
    const direct = validateDeclarativeVisualModel(raw.visualModel, { defaultType: rawType });
    if (direct.ok) {
      return {
        type: rawType,
        name: safeName,
        version,
        enabled: false,
        kind: 'legacy-disabled',
        installedAt,
        legacySource: cappedSource,
        recoverable: true,
        recoveredModel: { ...direct.value, type: rawType },
        reason: 'Legacy JavaScript execution is disabled. Click Recover Visual Design to convert this saved layout safely.',
      };
    }
  }

  const recovered = tryRecoverLegacyVisualModel(cappedSource, rawType);
  return {
    type: rawType,
    name: safeName,
    version,
    enabled: false,
    kind: 'legacy-disabled',
    installedAt,
    legacySource: cappedSource,
    recoverable: recovered.ok,
    ...(recovered.ok ? { recoveredModel: recovered.model } : {}),
    reason: recovered.ok
      ? 'Legacy JavaScript execution is disabled. Visual layout was recognized safely and can be recovered.'
      : `Legacy JavaScript execution is disabled. ${recovered.reason}`,
  };
}

export function buildDeclarativeFields(model: VisualModel): DeclarativeFieldDescriptor[] {
  const fields: DeclarativeFieldDescriptor[] = [
    {
      section: 'Heading & Description',
      path: 'title',
      shortLabel: 'Heading',
      label: 'Component heading',
      type: 'text',
      overrideKey: 'meta:title',
    },
    {
      section: 'Heading & Description',
      path: 'subtitle',
      shortLabel: 'Subtitle',
      label: 'Component description',
      type: 'text',
      overrideKey: 'meta:subtitle',
    },
  ];
  (model.variables || []).forEach((variable, index) => {
    fields.push({
      section: 'Variables',
      path: `variables.${index}.value`,
      shortLabel: variable.name,
      label: `Default · ${variable.name}`,
      type: typeof variable.value === 'number' ? 'number' : typeof variable.value === 'boolean' ? 'checkbox' : 'text',
      overrideKey: `variable:${variable.name}:value`,
    });
  });
  (model.elements || []).forEach((part, index) => {
    const prefix = `elements.${index}.`;
    const rawTitle = part.type === 'input' ? part.placeholder : part.type === 'image' ? part.alt : part.text;
    const shortTitle = String(rawTitle || '').replace(/\s+/g, ' ').trim().slice(0, 22);
    const section = `${part.type[0].toUpperCase() + part.type.slice(1)}${shortTitle ? ' · ' + shortTitle : ' #' + (index + 1)}`;
    if (['text', 'button', 'card', 'badge', 'slider', 'progress', 'toggle', 'shape'].includes(part.type)) {
      fields.push({
        section,
        path: prefix + 'text',
        shortLabel: 'Text / Label',
        label: `${section} · Text`,
        type: 'textarea',
        overrideKey: `part:${part.id}:text`,
      });
    }
    if (part.type === 'input') {
      fields.push({
        section,
        path: prefix + 'placeholder',
        shortLabel: 'Placeholder',
        label: `${section} · Placeholder`,
        type: 'text',
        overrideKey: `part:${part.id}:placeholder`,
      });
    }
    if (part.type === 'image') {
      fields.push({
        section,
        path: prefix + 'src',
        shortLabel: 'Image URL',
        label: `${section} · Image URL`,
        type: 'text',
        overrideKey: `part:${part.id}:src`,
      });
      fields.push({
        section,
        path: prefix + 'alt',
        shortLabel: 'Alt text',
        label: `${section} · Alt text`,
        type: 'text',
        overrideKey: `part:${part.id}:alt`,
      });
    }
    if (part.type === 'slider' || part.type === 'progress') {
      fields.push({
        section,
        path: prefix + 'min',
        shortLabel: 'Min',
        label: `${section} · Min`,
        type: 'number',
        overrideKey: `part:${part.id}:min`,
      });
      fields.push({
        section,
        path: prefix + 'max',
        shortLabel: 'Max',
        label: `${section} · Max`,
        type: 'number',
        overrideKey: `part:${part.id}:max`,
      });
      fields.push({
        section,
        path: prefix + 'value',
        shortLabel: 'Default value',
        label: `${section} · Value`,
        type: 'number',
        overrideKey: `part:${part.id}:value`,
      });
    }
    fields.push({
      section,
      path: prefix + 'hidden',
      shortLabel: 'Hidden on this slide',
      label: `${section} · Hidden`,
      type: 'checkbox',
      overrideKey: `part:${part.id}:hidden`,
    });
  });
  return fields;
}

export interface DeclarativeRuntimeState {
  variables: Record<string, string | number | boolean>;
  visibility: Record<string, boolean>;
  textOverrides: Record<string, string>;
  values: Record<string, string | number | boolean>;
  message: string;
}

export function evaluateDeclarativeAction(
  action: VisualAction | null | undefined,
  rt: DeclarativeRuntimeState,
  parts: VisualPart[],
): boolean {
  if (!action || typeof action !== 'object') return false;
  if (!ALLOWED_ACTION_TYPES.has(action.type) || action.type === 'none') return false;

  const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
  const cond = action.condition || 'always';
  if (!ALLOWED_CONDITIONS.has(cond)) return false;

  if (cond !== 'always') {
    if (!action.conditionVariable || UNSAFE_KEYS.has(action.conditionVariable)) return false;
    const actual = has(rt.variables, action.conditionVariable) ? rt.variables[action.conditionVariable] : undefined;
    const expected = action.conditionValue ?? '';
    const actualNum = Number(actual);
    const expectedNum = Number(expected);
    const numeric = String(expected).trim() !== '' && Number.isFinite(actualNum) && Number.isFinite(expectedNum);
    let pass = false;
    switch (cond) {
      case 'equals':
        pass = numeric ? actualNum === expectedNum : String(actual) === String(expected);
        break;
      case 'not-equals':
        pass = numeric ? actualNum !== expectedNum : String(actual) !== String(expected);
        break;
      case 'greater':
        pass = Number.isFinite(actualNum) && Number.isFinite(expectedNum) && actualNum > expectedNum;
        break;
      case 'less':
        pass = Number.isFinite(actualNum) && Number.isFinite(expectedNum) && actualNum < expectedNum;
        break;
      case 'truthy':
        pass = Boolean(actual) && String(actual) !== 'false' && String(actual) !== '0';
        break;
      case 'falsy':
        pass = !actual || String(actual) === 'false' || String(actual) === '0';
        break;
    }
    if (!pass) return false;
  }

  switch (action.type) {
    case 'show': {
      if (!action.target || UNSAFE_KEYS.has(action.target) || !parts.some(p => p.id === action.target)) return false;
      rt.visibility[action.target] = true;
      return true;
    }
    case 'hide': {
      if (!action.target || UNSAFE_KEYS.has(action.target) || !parts.some(p => p.id === action.target)) return false;
      rt.visibility[action.target] = false;
      return true;
    }
    case 'toggle': {
      if (!action.target || UNSAFE_KEYS.has(action.target)) return false;
      const targetPart = parts.find(p => p.id === action.target);
      if (!targetPart) return false;
      const cur = has(rt.visibility, action.target) ? rt.visibility[action.target] : !targetPart.hidden;
      rt.visibility[action.target] = !cur;
      return true;
    }
    case 'set-text': {
      if (!action.target || UNSAFE_KEYS.has(action.target) || !parts.some(p => p.id === action.target)) return false;
      rt.textOverrides[action.target] = interpolateTemplate(String(action.value ?? ''), rt.variables);
      return true;
    }
    case 'increment': {
      if (!action.variable || UNSAFE_KEYS.has(action.variable) || !VAR_NAME_RE.test(action.variable)) return false;
      const cur = Number(has(rt.variables, action.variable) ? rt.variables[action.variable] : 0) || 0;
      const delta = Number.isFinite(Number(action.amount)) ? Number(action.amount) : 1;
      rt.variables[action.variable] = cur + delta;
      return true;
    }
    case 'decrement': {
      if (!action.variable || UNSAFE_KEYS.has(action.variable) || !VAR_NAME_RE.test(action.variable)) return false;
      const cur = Number(has(rt.variables, action.variable) ? rt.variables[action.variable] : 0) || 0;
      const delta = Number.isFinite(Number(action.amount)) ? Number(action.amount) : 1;
      rt.variables[action.variable] = cur - delta;
      return true;
    }
    case 'set-variable': {
      if (!action.variable || UNSAFE_KEYS.has(action.variable) || !VAR_NAME_RE.test(action.variable)) return false;
      const rawVal = action.value ?? '';
      if (typeof rawVal === 'string') {
        if (rawVal === 'true') rt.variables[action.variable] = true;
        else if (rawVal === 'false') rt.variables[action.variable] = false;
        else if (rawVal.trim() !== '' && Number.isFinite(Number(rawVal))) rt.variables[action.variable] = Number(rawVal);
        else rt.variables[action.variable] = interpolateTemplate(rawVal, rt.variables);
      } else if (typeof rawVal === 'number' && Number.isFinite(rawVal)) {
        rt.variables[action.variable] = rawVal;
      }
      return true;
    }
    case 'toggle-variable': {
      if (!action.variable || UNSAFE_KEYS.has(action.variable) || !VAR_NAME_RE.test(action.variable)) return false;
      const cur = Boolean(has(rt.variables, action.variable) ? rt.variables[action.variable] : false);
      rt.variables[action.variable] = !cur;
      return true;
    }
    case 'message': {
      rt.message = interpolateTemplate(String(action.value ?? ''), rt.variables);
      return true;
    }
    default:
      return false;
  }
}

export function validateComponentLibraryImport(raw: unknown): ValidationResult<{
  declarative: DeclarativeComponentRecord[];
  legacy: LegacyQuarantineRecord[];
}> {
  const safeTree = checkSafeTree(raw);
  if (!safeTree.ok) return safeTree;
  if (!isPlainObject(raw)) {
    return { ok: false, error: 'Component library file must contain a JSON object.' };
  }
  const format = raw.format;
  if (format !== DECLARATIVE_LIBRARY_FORMAT && format !== LEGACY_LIBRARY_FORMAT) {
    return {
      ok: false,
      error: 'This is not a Kinetic visual component library. Choose a .kds-components.json library export.',
    };
  }
  if (!Array.isArray(raw.components) || !raw.components.length) {
    return { ok: false, error: 'The component library contains no components.' };
  }
  if (raw.components.length > 100) {
    return { ok: false, error: 'The component library exceeds the 100-component import limit.' };
  }

  const declarative: DeclarativeComponentRecord[] = [];
  const legacy: LegacyQuarantineRecord[] = [];
  const seen = new Set<string>();

  for (const item of raw.components) {
    if (!isPlainObject(item)) return { ok: false, error: 'The library contains an invalid component entry.' };
    if (typeof item.type !== 'string' || !COMPONENT_TYPE_RE.test(item.type)) {
      return { ok: false, error: `Invalid component identifier "${String(item.type)}".` };
    }
    if (seen.has(item.type)) {
      return { ok: false, error: `The library contains a duplicate component: ${item.type}.` };
    }
    seen.add(item.type);

    if (format === DECLARATIVE_LIBRARY_FORMAT && item.kind === 'declarative') {
      const res = validateDeclarativeRecord(item);
      if (!res.ok) return res;
      declarative.push(res.value);
    } else if (typeof item.source === 'string' || typeof item.legacySource === 'string' || item.kind === 'legacy-disabled') {
      const quarantined = quarantineLegacyRecord(item);
      if (!quarantined) return { ok: false, error: `Could not quarantine legacy component "${item.type}".` };
      legacy.push(quarantined);
    } else if (item.visualModel !== undefined) {
      const res = validateDeclarativeRecord({
        type: item.type,
        name: item.name,
        version: item.version ?? 1,
        enabled: item.enabled ?? true,
        kind: 'declarative',
        schemaVersion: 1,
        installedAt: item.installedAt ?? new Date().toISOString(),
        visualModel: item.visualModel,
      });
      if (!res.ok) return res;
      declarative.push(res.value);
    } else {
      return { ok: false, error: `Component "${item.type}" is missing a valid declarative model.` };
    }
  }

  return { ok: true, value: { declarative, legacy } };
}

export const COMPACT_COMPONENT_INSERTION_DEFAULTS = Object.freeze({
  maxWidth: 560,
  maxHeight: 360,
  minWidth: 120,
  minHeight: 80,
});

/**
 * Computes a sensible compact slide-instance size for a declarative visual
 * component while preserving exact aspect ratio and never upscaling small models.
 * Keeps authored model dimensions untouched as the internal coordinate system.
 */
export function computeCompactComponentInsertionSize(
  authoredWidth: unknown,
  authoredHeight: unknown,
  opts: {
    stageWidth?: number;
    stageHeight?: number;
    maxWidth?: number;
    maxHeight?: number;
    minWidth?: number;
    minHeight?: number;
  } = {},
): { width: number; height: number; scale: number } {
  const rawW = Number(authoredWidth);
  const rawH = Number(authoredHeight);
  const baseW = Number.isFinite(rawW) && rawW > 0 ? rawW : 800;
  const baseH = Number.isFinite(rawH) && rawH > 0 ? rawH : 450;

  const stageW = Number.isFinite(Number(opts.stageWidth)) && Number(opts.stageWidth) > 0 ? Number(opts.stageWidth) : 1280;
  const stageH = Number.isFinite(Number(opts.stageHeight)) && Number(opts.stageHeight) > 0 ? Number(opts.stageHeight) : 720;
  const maxW = Math.min(stageW - 64, Number.isFinite(Number(opts.maxWidth)) ? Number(opts.maxWidth) : COMPACT_COMPONENT_INSERTION_DEFAULTS.maxWidth);
  const maxH = Math.min(stageH - 64, Number.isFinite(Number(opts.maxHeight)) ? Number(opts.maxHeight) : COMPACT_COMPONENT_INSERTION_DEFAULTS.maxHeight);
  const minW = Math.max(24, Number.isFinite(Number(opts.minWidth)) ? Number(opts.minWidth) : COMPACT_COMPONENT_INSERTION_DEFAULTS.minWidth);
  const minH = Math.max(24, Number.isFinite(Number(opts.minHeight)) ? Number(opts.minHeight) : COMPACT_COMPONENT_INSERTION_DEFAULTS.minHeight);

  // Never upscale components that already fit within the compact target box.
  const fitScale = Math.min(1, maxW / baseW, maxH / baseH);
  let width = Math.round(baseW * fitScale);
  let height = Math.round(baseH * fitScale);

  // Respect readable minimums only when downscaling would shrink below floor
  // and without exceeding the compact maximum or distorting aspect ratio.
  if (width < minW && baseW >= minW) {
    const bump = Math.min(maxW / baseW, maxH / baseH, minW / baseW);
    width = Math.round(baseW * bump);
    height = Math.round(baseH * bump);
  }
  if (height < minH && baseH >= minH) {
    const bump = Math.min(maxW / baseW, maxH / baseH, minH / baseH);
    width = Math.round(baseW * bump);
    height = Math.round(baseH * bump);
  }

  width = Math.max(24, Math.min(Math.max(24, Math.round(maxW)), width));
  height = Math.max(24, Math.min(Math.max(24, Math.round(maxH)), height));
  const scale = Number(Math.min(width / baseW, height / baseH).toFixed(4));
  return { width, height, scale };
}

