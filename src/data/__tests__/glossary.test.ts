import { describe, expect, it } from 'vitest';
import { CONSTELLATION_META } from '../../sim/constants';
import {
  GLOSSARY_CATEGORIES,
  GLOSSARY_TERMS,
  buildHighlightRegex,
  filterGlossaryTerms,
  splitHighlightSegments,
  tokenizeQuery,
} from '../glossary';

describe('GNSS 离线术语词库数据完整性', () => {
  it('所有术语 ID 唯一、覆盖 01–06 全部章节且锚点合法', () => {
    const ids = new Set(GLOSSARY_TERMS.map((t) => t.id));
    expect(ids.size).toBe(GLOSSARY_TERMS.length);
    expect(GLOSSARY_TERMS.length).toBeGreaterThanOrEqual(30);

    const validCategories = new Set(
      GLOSSARY_CATEGORIES.filter((c) => c.id !== 'all').map((c) => c.id),
    );
    const coveredCategories = new Set<string>();

    for (const term of GLOSSARY_TERMS) {
      expect(validCategories.has(term.category)).toBe(true);
      coveredCategories.add(term.category);
      expect(term.abbr.trim().length).toBeGreaterThan(0);
      expect(term.en.trim().length).toBeGreaterThan(0);
      expect(term.zh.trim().length).toBeGreaterThan(0);
      expect(term.definition.trim().length).toBeGreaterThan(0);
      expect(term.chapterAnchor.startsWith('#')).toBe(true);
      for (const cid of term.constellations ?? []) {
        expect(CONSTELLATION_META[cid]).toBeDefined();
      }
    }

    expect(coveredCategories.size).toBe(validCategories.size);
  });

  it('pz90-gtrf 正确标注 GLONASS 与 Galileo 双星座徽章', () => {
    const term = GLOSSARY_TERMS.find((t) => t.id === 'pz90-gtrf');
    expect(term).toBeDefined();
    expect(term?.constellations).toEqual(['GLONASS', 'Galileo']);
  });
});

describe('glossary 检索与分类过滤', () => {
  it('tokenizeQuery 正确归一化大小写、去重并忽略多余空白', () => {
    expect(tokenizeQuery('  RTK   dop  rtk  ')).toEqual(['rtk', 'dop']);
    expect(tokenizeQuery('   ')).toEqual([]);
  });

  it('空查询 + all 分类返回完整词库；按章节分类仅返回对应术语', () => {
    expect(filterGlossaryTerms(GLOSSARY_TERMS, '', 'all')).toHaveLength(GLOSSARY_TERMS.length);

    const constellationTerms = filterGlossaryTerms(GLOSSARY_TERMS, '', 'constellation');
    expect(constellationTerms.length).toBeGreaterThan(0);
    expect(constellationTerms.every((t) => t.category === 'constellation')).toBe(true);
  });

  it('支持中英文大小写不敏感匹配与多关键词 AND 组合过滤', () => {
    const rtkHits = filterGlossaryTerms(GLOSSARY_TERMS, 'rtk', 'all');
    expect(rtkHits.some((t) => t.id === 'rtk')).toBe(true);
    expect(rtkHits.some((t) => t.id === 'ppp')).toBe(true);

    const multiHits = filterGlossaryTerms(GLOSSARY_TERMS, 'rtk 模糊度', 'all');
    expect(multiHits.length).toBeGreaterThan(0);
    expect(multiHits.some((t) => t.id === 'rtk')).toBe(true);
    expect(multiHits.some((t) => t.id === 'ambiguity-lambda')).toBe(true);
    expect(multiHits.every((t) => rtkHits.includes(t))).toBe(true);

    const glonassHits = filterGlossaryTerms(GLOSSARY_TERMS, 'GLONASS 坐标', 'constellation');
    expect(glonassHits.map((t) => t.id)).toContain('pz90-gtrf');

    expect(filterGlossaryTerms(GLOSSARY_TERMS, '不存在的术语xyz', 'all')).toEqual([]);
  });
});

describe('buildHighlightRegex 与 splitHighlightSegments 高亮分段', () => {
  it('按长度降序排列分支，避免短前缀遮蔽更长关键词', () => {
    const zhPattern = buildHighlightRegex(['电离', '电离层']);
    expect(zhPattern).not.toBeNull();
    expect(splitHighlightSegments('双频无电离层线性组合', zhPattern)).toEqual([
      { text: '双频无', matched: false },
      { text: '电离层', matched: true },
      { text: '线性组合', matched: false },
    ]);

    const enPattern = buildHighlightRegex(['do', 'dop', 'pdop']);
    expect(splitHighlightSegments('PDOP 与 DOP 指标', enPattern)).toEqual([
      { text: 'PDOP', matched: true },
      { text: ' 与 ', matched: false },
      { text: 'DOP', matched: true },
      { text: ' 指标', matched: false },
    ]);
  });

  it('正确转义正则元字符并保留原文大小写', () => {
    const pattern = buildHighlightRegex(['L1+L5', '(Carrier']);
    expect(splitHighlightSegments('IF (L1+L5 / L1+L2) 与 (carrier phase)', pattern)).toEqual([
      { text: 'IF (', matched: false },
      { text: 'L1+L5', matched: true },
      { text: ' / L1+L2) 与 ', matched: false },
      { text: '(carrier', matched: true },
      { text: ' phase)', matched: false },
    ]);
  });

  it('同一预编译正则可在多个文本间安全复用，无 lastIndex 状态污染', () => {
    const pattern = buildHighlightRegex(['rtk']);
    const first = splitHighlightSegments('RTK 固定解', pattern);
    const second = splitHighlightSegments('PPP-RTK 收敛', pattern);
    expect(first).toEqual([
      { text: 'RTK', matched: true },
      { text: ' 固定解', matched: false },
    ]);
    expect(second).toEqual([
      { text: 'PPP-', matched: false },
      { text: 'RTK', matched: true },
      { text: ' 收敛', matched: false },
    ]);
  });

  it('空词条或空文本时安全降级', () => {
    expect(buildHighlightRegex([])).toBeNull();
    expect(buildHighlightRegex(['   '])).toBeNull();
    expect(splitHighlightSegments('GNSS', null)).toEqual([{ text: 'GNSS', matched: false }]);
    expect(splitHighlightSegments('', buildHighlightRegex(['gnss']))).toEqual([]);
  });
});
