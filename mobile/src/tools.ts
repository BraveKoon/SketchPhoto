import type { Tab } from './screens/EditScreen';

export type ToolCategory = 'adjust' | 'filter' | 'crop' | 'doc';
export interface Tool { id: string; icon: string; title: string; desc: string; cat: ToolCategory; tab?: Tab; doc?: boolean }

export const CATEGORIES: ReadonlyArray<{ id: ToolCategory; label: string }> = [
  { id: 'adjust', label: '보정' }, { id: 'filter', label: '필터' }, { id: 'crop', label: '자르기' }, { id: 'doc', label: '문서' },
];

export const TOOLS: ReadonlyArray<Tool> = [
  { id: 'light', icon: '☀️', title: '밝기·대비', desc: '노출, 대비, 밝은 곳·어두운 곳을 알맞게 맞춰요.', cat: 'adjust', tab: 'adjust' },
  { id: 'color', icon: '🌡️', title: '색온도·색조', desc: '따뜻하게 또는 시원하게, 사진의 분위기를 바꿔요.', cat: 'adjust', tab: 'adjust' },
  { id: 'vivid', icon: '🎨', title: '채도·생생함', desc: '색을 더 선명하거나 차분하게 만들어요.', cat: 'adjust', tab: 'adjust' },
  { id: 'detail', icon: '🔍', title: '선명도·비네트', desc: '윤곽을 또렷하게, 가장자리를 은은하게 어둡게 해요.', cat: 'adjust', tab: 'adjust' },
  { id: 'presets', icon: '✨', title: '필터 11종', desc: '한 번 눌러 자동·비비드·따뜻함·필름 같은 느낌을 입혀요.', cat: 'filter', tab: 'filters' },
  { id: 'mono', icon: '🖤', title: '흑백·누아르', desc: '깊은 흑백 사진을 만들어요.', cat: 'filter', tab: 'filters' },
  { id: 'crop', icon: '✂️', title: '자르기', desc: '1:1, 4:3, 16:9 등 원하는 비율로 가운데를 잘라요.', cat: 'crop', tab: 'crop' },
  { id: 'rotate', icon: '🔄', title: '회전·뒤집기', desc: '90도씩 돌리고 좌우로 뒤집어요.', cat: 'crop', tab: 'crop' },
  { id: 'batch', icon: '🗂️', title: '여러 장 한 번에', desc: '한 사진의 보정을 모든 사진에 적용해요.', cat: 'adjust', tab: 'more' },
  { id: 'hwp', icon: '📄', title: '한글 문서에서 사진 꺼내기', desc: 'HWP·HWPX 문서 속 JPG·PNG 사진을 꺼내 보정해요.', cat: 'doc', doc: true },
];
