# Template Runtime i18n Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove the last static language caches in dev-workspace template definitions and export labels so template browsing, picker labels, and exported display text react to locale changes without a page refresh.

**Architecture:** Keep IDs, keywords, sample data, and enum values stable. Move only user-visible names, descriptions, category labels, and derived display labels behind runtime getters that read the current app locale. Reuse the existing `@/i18n` entry points so the rest of the app continues to use one translation source.

**Tech Stack:** Vue 3, TypeScript, `vue-i18n`, Vitest.

---

### Task 1: Convert template definitions to runtime getters

**Files:**
- Modify: `src/components/features/dev-workspace/templates/definitions/fields.ts`
- Modify: `src/components/features/dev-workspace/templates/definitions/project-entry.ts`
- Modify: `src/components/features/dev-workspace/templates/definitions/credentials.ts`
- Modify: `src/components/features/dev-workspace/templates/definitions/infrastructure.ts`
- Modify: `src/components/features/dev-workspace/templates/definitions/external-services.ts`
- Modify: `src/components/features/dev-workspace/templates/definitions/delivery.ts`
- Modify: `src/components/features/dev-workspace/templates/types.ts`
- Modify: `src/locales/zh-CN.json`
- Modify: `src/locales/en-US.json`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest'
import { setAppLocale } from '@/i18n'
import { getProjectEntryTemplates } from '@/components/features/dev-workspace/templates/definitions/project-entry'

describe('template definitions locale reactivity', () => {
  it('recomputes visible template labels when locale changes', () => {
    setAppLocale('zh-CN')
    expect(getProjectEntryTemplates()[0].name).toBe('项目网址')
    setAppLocale('en-US')
    expect(getProjectEntryTemplates()[0].name).toBe('Project website')
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `./node_modules/.bin/vitest run src/components/features/dev-workspace/__tests__/template-definitions-i18n.spec.ts -v`
Expected: fail because the template definitions are still treated as static enough to miss some visible strings.

- [ ] **Step 3: Write minimal implementation**

```ts
export function getProjectEntryTemplates(): TemplateDef[] {
  return [
    {
      id: 'project-website',
      categoryId: 'project-entry',
      formType: 'website',
      name: tr('项目网址', 'Project website'),
      description: tr('生产站、测试站、API 文档和状态页。', 'Production sites, staging sites, API docs, and status pages.'),
      // ...
    },
  ]
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `./node_modules/.bin/vitest run src/components/features/dev-workspace/__tests__/template-definitions-i18n.spec.ts -v`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/features/dev-workspace/templates/definitions/*.ts src/components/features/dev-workspace/templates/types.ts src/locales/zh-CN.json src/locales/en-US.json src/components/features/dev-workspace/__tests__/template-definitions-i18n.spec.ts
git commit -m "feat: make template definitions locale reactive"
```

### Task 2: Make export labels runtime aware

**Files:**
- Modify: `src/components/features/dev-workspace/export-format-labels.ts`
- Modify: `src/components/features/dev-workspace/config-export-formatters.ts`
- Modify: `src/locales/zh-CN.json`
- Modify: `src/locales/en-US.json`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest'
import { setAppLocale } from '@/i18n'
import { getExportFormatLabel } from '@/components/features/dev-workspace/export-format-labels'

describe('export labels', () => {
  it('switches labels when locale changes', () => {
    setAppLocale('zh-CN')
    expect(getExportFormatLabel('database')).toBe('数据库')
    setAppLocale('en-US')
    expect(getExportFormatLabel('database')).toBe('Database')
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `./node_modules/.bin/vitest run src/components/features/dev-workspace/__tests__/export-format-labels.spec.ts -v`
Expected: fail because the file still exports static label maps.

- [ ] **Step 3: Write minimal implementation**

```ts
import { t } from '@/i18n'

export function getExportFormatLabel(type: string) {
  return t(`devWorkspace.exportFormatLabels.${type}`) || type
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `./node_modules/.bin/vitest run src/components/features/dev-workspace/__tests__/export-format-labels.spec.ts -v`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/components/features/dev-workspace/export-format-labels.ts src/components/features/dev-workspace/config-export-formatters.ts src/locales/zh-CN.json src/locales/en-US.json
git commit -m "feat: localize export labels at runtime"
```

### Task 3: Verify app-wide locale switching and regressions

**Files:**
- Modify: `src/components/features/dev-workspace/__tests__/paste-recognition.spec.ts`
- Modify: `src/components/features/dev-workspace/__tests__/template-registry.spec.ts`
- Modify: `src/components/features/dev-workspace/__tests__/config-export-formatters.spec.ts`

- [ ] **Step 1: Extend tests to use `setAppLocale()` for both `zh-CN` and `en-US` cases**
- [ ] **Step 2: Run the focused test suite**

Run: `./node_modules/.bin/vitest run src/components/features/dev-workspace/__tests__/template-definitions-i18n.spec.ts src/components/features/dev-workspace/__tests__/export-format-labels.spec.ts src/components/features/dev-workspace/__tests__/paste-recognition.spec.ts src/components/features/dev-workspace/__tests__/template-registry.spec.ts src/components/features/dev-workspace/__tests__/config-export-formatters.spec.ts`
Expected: all pass.

- [ ] **Step 3: Run production verification**

Run: `./node_modules/.bin/vue-tsc --noEmit && ./node_modules/.bin/vite build`
Expected: both pass.

- [ ] **Step 4: Commit**

```bash
git add src/components/features/dev-workspace/__tests__/*.spec.ts
git commit -m "test: cover locale reactive template labels"
```
