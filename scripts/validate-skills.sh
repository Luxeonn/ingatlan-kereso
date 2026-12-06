#!/usr/bin/env bash
# ==============================================================================
# scripts/validate-skills.sh
# Deterministic offline validation for AI specialist skills and directives.
#
# Enforces:
#  1. Valid relative Markdown links (no broken links or file:// URIs)
#  2. No banned words, obsolete technology claims, or forbidden Lombok annotations
#  3. Architectural guardrails, frontend OpenAPI derivation, and type-safety zero-tolerance checks
#  4. PR template compliance, version alignment, and PR compliance test suite
#
# Exit codes:
#  0 when all checks pass
#  1 when any diagnostic violation is found (fail closed)
# ==============================================================================

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

VERBOSE=false
for arg in "$@"; do
  case "$arg" in
    -v|--verbose) VERBOSE=true ;;
    -h|--help)
      echo "Usage: $0 [-v|--verbose] [-h|--help]"
      echo "Validates AI directives, Markdown links, architectural guardrails, and PR compliance."
      exit 0
      ;;
  esac
done

ERRORS=0

log_fail() {
  local msg="$1"
  local file="${2:-}"
  local line="${3:-}"
  if [ -n "$file" ] && [ -n "$line" ]; then
    if [ -n "${GITHUB_ACTIONS:-}" ]; then
      echo "::error file=${file},line=${line}::${msg}"
    fi
    echo "❌ [FAIL] ${file}:${line}: ${msg}"
  elif [ -n "$file" ]; then
    if [ -n "${GITHUB_ACTIONS:-}" ]; then
      echo "::error file=${file}::${msg}"
    fi
    echo "❌ [FAIL] ${file}: ${msg}"
  else
    echo "❌ [FAIL] ${msg}"
  fi
  ERRORS=$((ERRORS + 1))
}

log_pass() {
  if [ "$VERBOSE" = true ]; then
    echo "✅ [PASS] $1"
  fi
}

echo "=============================================================================="
echo "      PROPERTY SEARCH — OFFLINE DETERMINISTIC GUARDRAILS & DIRECTIVES CHECK   "
echo "=============================================================================="
echo "Working directory: $REPO_ROOT"
echo ""

# ------------------------------------------------------------------------------
# 1. Markdown links and relative file paths
# ------------------------------------------------------------------------------
echo "--- [1/4] Validating relative Markdown links and file paths ---"

DOC_FILES=(
  "README.md"
  "AGENTS.md"
  "src/AGENTS.md"
  "frontend/AGENTS.md"
  "tools/AGENTS.md"
  "CONTRIBUTING.md"
  "SECURITY.md"
  ".github/pull_request_template.md"
)

[ -f ".agents/agents/pr-reviewer/agent.md" ] && DOC_FILES+=(".agents/agents/pr-reviewer/agent.md")
[ -f "docs/architecture.md" ] && DOC_FILES+=("docs/architecture.md")
[ -f "docs/pr-compliance.md" ] && DOC_FILES+=("docs/pr-compliance.md")
[ -f "docs/PROJECT.md" ] && DOC_FILES+=("docs/PROJECT.md")
[ -f "frontend/README.md" ] && DOC_FILES+=("frontend/README.md")
[ -f "docs/architecture/type-safety/allowlist.md" ] && DOC_FILES+=("docs/architecture/type-safety/allowlist.md")
[ -f "docs/architecture/type-safety/audit.md" ] && DOC_FILES+=("docs/architecture/type-safety/audit.md")

for doc in "${DOC_FILES[@]}"; do
  [ -f "$doc" ] || continue
  doc_dir="$(dirname "$doc")"

  while IFS= read -r line_info; do
    [ -n "$line_info" ] || continue
    line_num="${line_info%%:*}"
    link_match="${line_info#*:}"
    target=$(echo "$link_match" | sed -E 's/.*\]\(([^)]+)\)/\1/' | tr -d '\r' | xargs)

    if [[ "$target" =~ ^file:// ]]; then
      log_fail "Forbidden local URI scheme (file://): '$target'" "$doc" "$line_num"
      continue
    fi
    if [[ "$target" =~ ^[a-zA-Z]: ]]; then
      log_fail "Forbidden absolute drive path: '$target'" "$doc" "$line_num"
      continue
    fi
    if [[ "$target" =~ ^https?:// ]] || [[ "$target" =~ ^mailto: ]] || [[ "$target" =~ ^# ]]; then
      continue
    fi

    clean_target=$(echo "$target" | sed -E 's/[#?].*//')
    [ -n "$clean_target" ] || continue
    cand1="$doc_dir/$clean_target"
    cand2="$clean_target"
    if [ ! -e "$cand1" ] && [ ! -e "$cand2" ]; then
      log_fail "Broken relative link target: '$target' (resolved as '$cand1' or '$cand2')" "$doc" "$line_num"
    else
      log_pass "$doc:$line_num valid relative link '$clean_target'"
    fi
  done < <(grep -n -o -E '\[[^]]*\]\([^)]+\)' "$doc" || true)
done

# ------------------------------------------------------------------------------
# 2. Banned words and obsolete claims
# ------------------------------------------------------------------------------
echo ""
echo "--- [2/4] Scanning for banned words and obsolete technology claims ---"

while IFS= read -r match; do
  [ -n "$match" ] || continue
  f=$(echo "$match" | cut -d: -f1)
  l=$(echo "$match" | cut -d: -f2)
  log_fail "Banned token 'file://' found in Markdown file" "$f" "$l"
done < <(grep -rnI 'file://' README.md AGENTS.md src/AGENTS.md frontend/AGENTS.md tools/AGENTS.md .github/ .agents/ docs/ 2>/dev/null || true)

while IFS= read -r match; do
  [ -n "$match" ] || continue
  f=$(echo "$match" | cut -d: -f1)
  l=$(echo "$match" | cut -d: -f2)
  log_fail "Obsolete workflow reference 'pr-review.yml' (use 'pr-build.yml')" "$f" "$l"
done < <(grep -rnI 'pr-review\.yml' README.md AGENTS.md src/AGENTS.md frontend/AGENTS.md tools/AGENTS.md .github/ .agents/ docs/ 2>/dev/null || true)

while IFS= read -r match; do
  [ -n "$match" ] || continue
  f=$(echo "$match" | cut -d: -f1)
  l=$(echo "$match" | cut -d: -f2)
  log_fail "Banned reference 'WebDashboardHtml' (class decommissioned)" "$f" "$l"
done < <(grep -rnI 'WebDashboardHtml' README.md AGENTS.md src/AGENTS.md frontend/AGENTS.md tools/AGENTS.md .github/ .agents/ src/ 2>/dev/null || true)

while IFS= read -r match; do
  [ -n "$match" ] || continue
  f=$(echo "$match" | cut -d: -f1)
  l=$(echo "$match" | cut -d: -f2)
  log_fail "Banned command 'mvn' (use Gradle: './gradlew')" "$f" "$l"
done < <(grep -rnI -E '(mvn[[:space:]]|mvn test|mvn-compile)' README.md AGENTS.md src/AGENTS.md frontend/AGENTS.md tools/AGENTS.md .github/ .agents/ docs/ 2>/dev/null || true)

BANNED_PERSISTENCE_FILES=(
  ".agents/agents/pr-reviewer/agent.md"
  ".github/pull_request_template.md"
  "README.md"
  "AGENTS.md"
  "src/AGENTS.md"
  "frontend/AGENTS.md"
  "tools/AGENTS.md"
)

for target in "${BANNED_PERSISTENCE_FILES[@]}"; do
  [ -f "$target" ] || continue
  while IFS= read -r match; do
    [ -n "$match" ] || continue
    l=$(echo "$match" | cut -d: -f1)
    content=$(echo "$match" | cut -d: -f2-)
    echo "$content" | grep -qiE "(retired|deprecated|historical|phased out|removed|legacy)" && continue
    log_fail "Banned term 'sqlite' found in active instruction" "$target" "$l"
  done < <(grep -n -i 'sqlite' "$target" || true)

  while IFS= read -r match; do
    [ -n "$match" ] || continue
    l=$(echo "$match" | cut -d: -f1)
    content=$(echo "$match" | cut -d: -f2-)
    echo "$content" | grep -qiE "(retired|deprecated|historical|phased out|removed|legacy)" && continue
    log_fail "Banned term 'nitrite' found in active instruction" "$target" "$l"
  done < <(grep -n -i 'nitrite' "$target" || true)
done

while IFS= read -r match; do
  [ -n "$match" ] || continue
  f=$(echo "$match" | cut -d: -f1)
  l=$(echo "$match" | cut -d: -f2)
  log_fail "Banned persistence keyword found in source code / build script" "$f" "$l"
done < <(grep -rniI -E '(sqlite|nitrite)' src/main/ build.gradle.kts 2>/dev/null || true)

while IFS= read -r match; do
  [ -n "$match" ] || continue
  f=$(echo "$match" | cut -d: -f1)
  l=$(echo "$match" | cut -d: -f2)
  log_fail "Forbidden Lombok annotation/import (@Data, @EqualsAndHashCode, @ToString, @SneakyThrows) found in Java source" "$f" "$l"
done < <(grep -rnI -E '^[[:space:]]*(import[[:space:]]+lombok\.(Data|EqualsAndHashCode|ToString|SneakyThrows);|@(lombok\.)?(Data|EqualsAndHashCode|ToString|SneakyThrows)\b)' src/ 2>/dev/null || true)

# ------------------------------------------------------------------------------
# 3. Architectural guardrails & frontend OpenAPI derivation
# ------------------------------------------------------------------------------
echo ""
echo "--- [3/4] Validating architectural guardrails & frontend OpenAPI derivation ---"

# 6.1 Frontend OpenAPI type derivation (no manual DTO duplication in frontend/src/types/)
for type_file in frontend/src/types/*.ts; do
  [ -f "$type_file" ] || continue
  filename="$(basename "$type_file")"
  if [ "$filename" = "generated-api.ts" ]; then
    continue
  fi
  if ! grep -q "components\['schemas'\]" "$type_file"; then
    log_fail "Frontend type file must derive schemas from generated-api.ts (missing components['schemas']): $type_file" "$type_file"
  else
    log_pass "Frontend type file '$filename' derives schemas from generated-api.ts"
  fi
done

# 6.2 Single-point SSRF isolation: Jsoup.connect must only occur in HttpFetcher.java
while IFS= read -r match; do
  [ -n "$match" ] || continue
  f=$(echo "$match" | cut -d: -f1)
  l=$(echo "$match" | cut -d: -f2)
  if [[ "$f" != *"HttpFetcher.java" ]]; then
    log_fail "SSRF violation: direct Jsoup.connect call outside HttpFetcher.java" "$f" "$l"
  else
    log_pass "Jsoup.connect isolated in $f:$l"
  fi
done < <(grep -rnI 'Jsoup\.connect' src/main/java/ 2>/dev/null || true)

# 6.3 Virtual thread non-pinning: no synchronized anywhere in src/main/java/ingatlanok/
while IFS= read -r match; do
  [ -n "$match" ] || continue
  f=$(echo "$match" | cut -d: -f1)
  l=$(echo "$match" | cut -d: -f2)
  log_fail "Virtual thread pinning violation: 'synchronized' keyword found in Java source" "$f" "$l"
done < <(grep -rnI --include="*.java" -E '\bsynchronized\b' src/main/java/ingatlanok/ 2>/dev/null || true)

# 6.4 Persistence encapsulation: no repository imports outside persistence
while IFS= read -r match; do
  [ -n "$match" ] || continue
  f=$(echo "$match" | cut -d: -f1)
  l=$(echo "$match" | cut -d: -f2)
  log_fail "Persistence encapsulation violation: direct repository import outside persistence package" "$f" "$l"
done < <(grep -rnI 'import ingatlanok\.persistence\.repository\.' src/main/java/ingatlanok/core/ src/main/java/ingatlanok/portal/ src/main/java/ingatlanok/web/ src/main/java/ingatlanok/presentation/ src/main/java/ingatlanok/model/ 2>/dev/null || true)

# 6.5 Forbidden direct window.open calls in frontend components
while IFS= read -r match; do
  [ -n "$match" ] || continue
  f=$(echo "$match" | cut -d: -f1)
  l=$(echo "$match" | cut -d: -f2)
  log_fail "Direct window.open is forbidden in frontend components (use openExternalUrl from src/utils/formatters.ts)" "$f" "$l"
done < <(grep -rnI -E '\bwindow\.open\b' frontend/src/components/ 2>/dev/null || true)

# 6.6 Exception-free unidirectional layer flow: lower layers never import presentation
while IFS= read -r match; do
  [ -n "$match" ] || continue
  f=$(echo "$match" | cut -d: -f1)
  l=$(echo "$match" | cut -d: -f2)
  log_fail "Layer violation: lower layer imports presentation package" "$f" "$l"
done < <(grep -rnI 'import ingatlanok\.presentation\.' src/main/java/ingatlanok/core/ src/main/java/ingatlanok/persistence/ src/main/java/ingatlanok/portal/ src/main/java/ingatlanok/model/ src/main/java/ingatlanok/common/ 2>/dev/null || true)

# 6.7 No test-mode branching in production: app.test-mode restricted strictly to HttpFetcher.java
while IFS= read -r match; do
  [ -n "$match" ] || continue
  f=$(echo "$match" | cut -d: -f1)
  l=$(echo "$match" | cut -d: -f2)
  if [[ "$f" != *"HttpFetcher.java" ]]; then
    log_fail "Test-mode leak: 'app.test-mode' found outside HttpFetcher.java in production code" "$f" "$l"
  else
    log_pass "app.test-mode isolated in $f:$l"
  fi
done < <(grep -rnI 'app\.test-mode' src/main/java/ 2>/dev/null || true)

# 6.8 E2E TypeScript coverage enforcement: frontend/tsconfig.json must include e2e directory
TSCONFIG="frontend/tsconfig.json"
if [ -f "$TSCONFIG" ]; then
  if ! grep -q '"e2e"' "$TSCONFIG"; then
    log_fail "tsconfig.json must include 'e2e' in the include array to ensure full TypeScript checking" "$TSCONFIG"
  else
    log_pass "frontend/tsconfig.json includes 'e2e' directory"
  fi
fi

# 6.9 Frontend multi-source domain invariant AST rule in eslint.config.js
ESLINT_CFG="frontend/eslint.config.js"
if [ -f "$ESLINT_CFG" ]; then
  if ! grep -q "amountHuf" "$ESLINT_CFG" || ! grep -q "pricePerSquareMeter" "$ESLINT_CFG"; then
    log_fail "eslint.config.js must enforce no-restricted-syntax on amountHuf and pricePerSquareMeter to preserve multi-source domain invariants" "$ESLINT_CFG"
  else
    log_pass "frontend/eslint.config.js enforces multi-source AST rules"
  fi
fi

# 6.10 Validate allowlist entries in docs/architecture/type-safety/allowlist.md
ALLOWLIST_FILE="docs/architecture/type-safety/allowlist.md"
if [ ! -f "$ALLOWLIST_FILE" ]; then
  log_fail "Type-safety allowlist file missing: $ALLOWLIST_FILE" "$ALLOWLIST_FILE"
else
  allowlist_count=0
  while IFS= read -r line; do
    [ -n "$line" ] || continue
    id=$(echo "$line" | awk -F'|' '{print $2}' | tr -d '`' | xargs)
    scope=$(echo "$line" | awk -F'|' '{print $3}' | tr -d '`' | xargs)
    [ -n "$id" ] && [ -n "$scope" ] || continue
    allowlist_count=$((allowlist_count + 1))
    if [ ! -e "$scope" ]; then
      log_fail "Allowlist entry '$id' specifies non-existent scope: '$scope'" "$ALLOWLIST_FILE"
    else
      log_pass "Allowlist entry '$id' maps to valid file scope '$scope'"
    fi
  done < <(grep -E '^\s*\|\s*`?ALLOW-[A-Z0-9_-]+`?\s*\|' "$ALLOWLIST_FILE" || true)

  if [ "$allowlist_count" -eq 0 ]; then
    log_fail "Type-safety allowlist contains no valid entries in $ALLOWLIST_FILE" "$ALLOWLIST_FILE"
  fi
fi

# 6.11 Zero-tolerance check: @SuppressWarnings in src/main/java/
suppress_warnings_found=0
while IFS= read -r match; do
  [ -n "$match" ] || continue
  f=$(echo "$match" | cut -d: -f1)
  l=$(echo "$match" | cut -d: -f2)
  suppress_warnings_found=$((suppress_warnings_found + 1))
  log_fail "Type-safety bypass: '@SuppressWarnings' is forbidden in production Java code" "$f" "$l"
done < <(grep -rnI --include="*.java" -E '@SuppressWarnings\b' src/main/java/ 2>/dev/null || true)
if [ "$suppress_warnings_found" -eq 0 ]; then
  log_pass "Zero @SuppressWarnings annotations found in src/main/java/"
fi

# 6.12 Zero-tolerance check: Class.forName in src/main/java/
class_for_name_found=0
while IFS= read -r match; do
  [ -n "$match" ] || continue
  f=$(echo "$match" | cut -d: -f1)
  l=$(echo "$match" | cut -d: -f2)
  class_for_name_found=$((class_for_name_found + 1))
  log_fail "Type-safety bypass: 'Class.forName' reflective loading is forbidden in production Java code" "$f" "$l"
done < <(grep -rnI --include="*.java" -E 'Class\.forName\b' src/main/java/ 2>/dev/null || true)
if [ "$class_for_name_found" -eq 0 ]; then
  log_pass "Zero Class.forName reflection calls found in src/main/java/"
fi

# 6.13 Zero-tolerance check: @ts-ignore, @ts-nocheck, @ts-expect-error in frontend/src/ and frontend/e2e/
ts_suppress_found=0
while IFS= read -r match; do
  [ -n "$match" ] || continue
  f=$(echo "$match" | cut -d: -f1)
  l=$(echo "$match" | cut -d: -f2)
  ts_suppress_found=$((ts_suppress_found + 1))
  log_fail "Type-safety bypass: TypeScript compiler suppression is forbidden in frontend code" "$f" "$l"
done < <(grep -rnI --include="*.ts" --include="*.tsx" -E '@ts-(ignore|nocheck|expect-error)\b' frontend/src/ frontend/e2e/ 2>/dev/null || true)
if [ "$ts_suppress_found" -eq 0 ]; then
  log_pass "Zero TypeScript compiler suppressions found in frontend/src/ and frontend/e2e/"
fi

# 6.14 Verify .github/CODEOWNERS and non-tampering directives
CODEOWNERS_FILE=".github/CODEOWNERS"
if [ ! -f "$CODEOWNERS_FILE" ]; then
  log_fail "Missing required CODEOWNERS file: $CODEOWNERS_FILE" "$CODEOWNERS_FILE"
elif ! grep -q "@Luxeonn" "$CODEOWNERS_FILE"; then
  log_fail "CODEOWNERS file must assign repository owner @Luxeonn" "$CODEOWNERS_FILE"
else
  log_pass ".github/CODEOWNERS exists and assigns @Luxeonn"
fi

for agent_guide in "AGENTS.md" "src/AGENTS.md" "frontend/AGENTS.md" "tools/AGENTS.md"; do
  if [ ! -f "$agent_guide" ]; then
    log_fail "Agent guide missing: $agent_guide" "$agent_guide"
  else
    log_pass "Agent guide exists: '$agent_guide'"
  fi
done

if [ -f "AGENTS.md" ]; then
  if ! grep -qi "Non-Tampering" "AGENTS.md"; then
    log_fail "Agent guide 'AGENTS.md' must contain Non-Tampering governance rules" "AGENTS.md"
  else
    log_pass "Agent guide 'AGENTS.md' contains Non-Tampering governance rules"
  fi
fi

while IFS= read -r dup_gemini; do
  [ -n "$dup_gemini" ] || continue
  clean_dup="${dup_gemini#./}"
  log_fail "Duplicate GEMINI.md/gemini.md detected alongside AGENTS.md (context budget hazard): $clean_dup" "$clean_dup"
done < <(find . -maxdepth 3 -iname "gemini.md" -not -path "./.git/*" 2>/dev/null || true)

# ------------------------------------------------------------------------------
# 4. PR template compliance, banned review tokens & version alignment
# ------------------------------------------------------------------------------
echo ""
echo "--- [4/4] Validating PR template compliance, review tokens & version alignment ---"

PR_TEMPLATE=".github/pull_request_template.md"
if [ ! -f "$PR_TEMPLATE" ]; then
  log_fail "Missing PR template: $PR_TEMPLATE" "$PR_TEMPLATE"
else
  PR_SECTIONS=(
    "Miért készült"
    "Mit módosít"
  )
  for sec in "${PR_SECTIONS[@]}"; do
    if ! grep -qiE "^##.*${sec}" "$PR_TEMPLATE"; then
      log_fail "PR template missing section: '$sec'" "$PR_TEMPLATE"
    else
      log_pass "PR template contains section '$sec'"
    fi
  done
  if grep -q "\[OK\]" "$PR_TEMPLATE"; then
    log_fail "PR template contains forbidden/legacy token '[OK]' (use [NO_FINDING] or [NOT_APPLICABLE])" "$PR_TEMPLATE"
  else
    log_pass "PR template uses standard decision tokens"
  fi
fi

# 4.2 No legacy [OK]/[NOK] in approval gate instructions
while IFS= read -r match; do
  [ -n "$match" ] || continue
  f=$(echo "$match" | cut -d: -f1)
  l=$(echo "$match" | cut -d: -f2)
  log_fail "Legacy review token '[OK]' found in governance instruction" "$f" "$l"
done < <(grep -rnI -E '^\s*[-*]\s*\[[ xX]\]\s*.*\[OK\]' .github/ .agents/ docs/ 2>/dev/null || true)

# 4.3 Spring Boot version alignment: no obsolete 4.1.1 in active instructions
while IFS= read -r match; do
  [ -n "$match" ] || continue
  f=$(echo "$match" | cut -d: -f1)
  l=$(echo "$match" | cut -d: -f2)
  log_fail "Obsolete Spring Boot version '4.1.1' found (expected 4.1.2 per build.gradle.kts)" "$f" "$l"
done < <(grep -rnI 'Spring Boot 4\.1\.1' README.md AGENTS.md src/AGENTS.md frontend/AGENTS.md tools/AGENTS.md SECURITY.md docs/ .agents/ .github/ 2>/dev/null || true)

# 4.4 Execute PR compliance unit tests
if command -v node >/dev/null 2>&1; then
  if node --test scripts/test-verify-pr-compliance.mjs >/dev/null 2>&1; then
    log_pass "PR compliance test suite passed"
  else
    log_fail "PR compliance test suite failed (scripts/test-verify-pr-compliance.mjs)" "scripts/test-verify-pr-compliance.mjs"
  fi
fi

echo ""
echo "=============================================================================="
if [ "$ERRORS" -gt 0 ]; then
  echo "❌ VALIDATION FAILED: $ERRORS diagnostic violation(s) detected."
  echo "=============================================================================="
  exit 1
else
  echo "✅ VALIDATION PASSED: all directives, guardrails, and links comply."
  echo "=============================================================================="
  exit 0
fi
