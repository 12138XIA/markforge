import { diffLines, diffWordsWithSpace, diffChars } from 'diff';

export interface InlineSegment {
  text: string;
  changed: boolean;
}

export interface SplitDiffRow {
  id: number;
  kind: 'equal' | 'modified' | 'added' | 'removed';
  leftLine: number | null;
  rightLine: number | null;
  leftText: string;
  rightText: string;
  leftSegments?: InlineSegment[];
  rightSegments?: InlineSegment[];
}

export interface UnifiedDiffRow {
  id: number;
  kind: 'equal' | 'added' | 'removed';
  oldLine: number | null;
  newLine: number | null;
  text: string;
  segments?: InlineSegment[];
}

export interface DiffComputationResult {
  splitRows: SplitDiffRow[];
  unifiedRows: UnifiedDiffRow[];
  addedLines: number;
  removedLines: number;
  changeIndices: number[];
}

function splitChangeToLines(value: string): string[] {
  if (!value) return [];
  const lines = value.split('\n');
  if (lines.length > 0 && lines[lines.length - 1] === '') {
    lines.pop();
  }
  return lines;
}

function computeInlineHighlights(
  oldLine: string,
  newLine: string
): { leftSegments: InlineSegment[]; rightSegments: InlineSegment[] } {
  // Use character diff for mostly CJK lines, word diff for Latin/code lines
  const hasCjk = /[\u4e00-\u9fff]/.test(oldLine + newLine);
  const parts =
    hasCjk && oldLine.length + newLine.length < 400
      ? diffChars(oldLine, newLine)
      : diffWordsWithSpace(oldLine, newLine);

  const leftSegments: InlineSegment[] = [];
  const rightSegments: InlineSegment[] = [];

  for (const part of parts) {
    if (part.removed) {
      leftSegments.push({ text: part.value, changed: true });
    } else if (part.added) {
      rightSegments.push({ text: part.value, changed: true });
    } else {
      leftSegments.push({ text: part.value, changed: false });
      rightSegments.push({ text: part.value, changed: false });
    }
  }

  return { leftSegments, rightSegments };
}

export function computeLineStats(
  oldText: string,
  newText: string
): { added: number; removed: number } {
  const changes = diffLines(oldText, newText);
  let added = 0;
  let removed = 0;
  for (const c of changes) {
    const count = splitChangeToLines(c.value).length;
    if (c.added) added += count;
    else if (c.removed) removed += count;
  }
  return { added, removed };
}

export function computeFullDiff(oldText: string, newText: string): DiffComputationResult {
  const changes = diffLines(oldText, newText);
  const splitRows: SplitDiffRow[] = [];
  const unifiedRows: UnifiedDiffRow[] = [];

  let leftLineNum = 1;
  let rightLineNum = 1;
  let addedLines = 0;
  let removedLines = 0;
  let rowId = 0;
  let unifiedId = 0;

  let i = 0;
  while (i < changes.length) {
    const curr = changes[i];

    // Pair consecutive removed + added blocks as side-by-side modifications
    if (curr.removed && i + 1 < changes.length && changes[i + 1].added) {
      const remLines = splitChangeToLines(curr.value);
      const addLines = splitChangeToLines(changes[i + 1].value);
      removedLines += remLines.length;
      addedLines += addLines.length;

      const maxLen = Math.max(remLines.length, addLines.length);
      const pairCount = Math.min(remLines.length, addLines.length);

      // Precompute inline segments for paired lines
      const pairedSegs = new Array<{
        leftSegments: InlineSegment[];
        rightSegments: InlineSegment[];
      }>(pairCount);
      for (let k = 0; k < pairCount; k++) {
        pairedSegs[k] = computeInlineHighlights(remLines[k], addLines[k]);
      }

      for (let k = 0; k < maxLen; k++) {
        const hasLeft = k < remLines.length;
        const hasRight = k < addLines.length;
        if (hasLeft && hasRight) {
          splitRows.push({
            id: rowId++,
            kind: 'modified',
            leftLine: leftLineNum++,
            rightLine: rightLineNum++,
            leftText: remLines[k],
            rightText: addLines[k],
            leftSegments: pairedSegs[k].leftSegments,
            rightSegments: pairedSegs[k].rightSegments,
          });
        } else if (hasLeft) {
          splitRows.push({
            id: rowId++,
            kind: 'removed',
            leftLine: leftLineNum++,
            rightLine: null,
            leftText: remLines[k],
            rightText: '',
          });
        } else {
          splitRows.push({
            id: rowId++,
            kind: 'added',
            leftLine: null,
            rightLine: rightLineNum++,
            leftText: '',
            rightText: addLines[k],
          });
        }
      }

      // Unified rows: removed first, then added
      let uLeft = leftLineNum - remLines.length;
      let uRight = rightLineNum - addLines.length;
      for (let k = 0; k < remLines.length; k++) {
        unifiedRows.push({
          id: unifiedId++,
          kind: 'removed',
          oldLine: uLeft++,
          newLine: null,
          text: remLines[k],
          segments: k < pairCount ? pairedSegs[k].leftSegments : undefined,
        });
      }
      for (let k = 0; k < addLines.length; k++) {
        unifiedRows.push({
          id: unifiedId++,
          kind: 'added',
          oldLine: null,
          newLine: uRight++,
          text: addLines[k],
          segments: k < pairCount ? pairedSegs[k].rightSegments : undefined,
        });
      }

      i += 2;
      continue;
    }

    const lines = splitChangeToLines(curr.value);
    if (curr.removed) {
      removedLines += lines.length;
      for (const line of lines) {
        splitRows.push({
          id: rowId++,
          kind: 'removed',
          leftLine: leftLineNum,
          rightLine: null,
          leftText: line,
          rightText: '',
        });
        unifiedRows.push({
          id: unifiedId++,
          kind: 'removed',
          oldLine: leftLineNum,
          newLine: null,
          text: line,
        });
        leftLineNum++;
      }
    } else if (curr.added) {
      addedLines += lines.length;
      for (const line of lines) {
        splitRows.push({
          id: rowId++,
          kind: 'added',
          leftLine: null,
          rightLine: rightLineNum,
          leftText: '',
          rightText: line,
        });
        unifiedRows.push({
          id: unifiedId++,
          kind: 'added',
          oldLine: null,
          newLine: rightLineNum,
          text: line,
        });
        rightLineNum++;
      }
    } else {
      for (const line of lines) {
        splitRows.push({
          id: rowId++,
          kind: 'equal',
          leftLine: leftLineNum,
          rightLine: rightLineNum,
          leftText: line,
          rightText: line,
        });
        unifiedRows.push({
          id: unifiedId++,
          kind: 'equal',
          oldLine: leftLineNum,
          newLine: rightLineNum,
          text: line,
        });
        leftLineNum++;
        rightLineNum++;
      }
    }

    i++;
  }

  // Record start indices of change hunks in splitRows
  const changeIndices: number[] = [];
  let inChange = false;
  splitRows.forEach((row, idx) => {
    const isDiff = row.kind !== 'equal';
    if (isDiff && !inChange) {
      changeIndices.push(idx);
      inChange = true;
    } else if (!isDiff) {
      inChange = false;
    }
  });

  return {
    splitRows,
    unifiedRows,
    addedLines,
    removedLines,
    changeIndices,
  };
}
