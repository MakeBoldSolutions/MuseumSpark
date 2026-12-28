# AGENTS.md

## DevSpark
- DevSpark framework files live in `.devspark/`.
- Permanent project knowledge lives in `.knowledge/`; temporary work and command overrides live in `.devspark.work/`.
- Earlier project documentation is still in `.documentation/`.
- Resolve DevSpark commands through the first existing file:
  1. `.devspark.work/{git-user}/commands/devspark.{name}.md`
  2. `.devspark.work/commands/devspark.{name}.md`
  3. `.devspark/defaults/commands/devspark.{name}.md`
- Preserve user work in `.devspark.work/`, `.knowledge/` and `.documentation/`; upgrades refresh `.devspark/` only.
