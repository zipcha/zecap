import { describe, expect, it } from 'vitest';
import { wrapText } from './wrap';

// 글자 하나의 폭을 10으로 친다
const measure = (text: string) => [...text].length * 10;

describe('wrapText', () => {
  it('폭 안에 들어가면 한 줄', () => {
    expect(wrapText(measure, '비 오는 날', 100)).toEqual(['비 오는 날']);
  });

  it('띄어쓰기에서 끊는다', () => {
    expect(wrapText(measure, '비 오는 날의 편의점', 50)).toEqual(['비 오는', '날의', '편의점']);
  });

  it('낱말이 폭보다 길면 글자 단위로 끊는다', () => {
    expect(wrapText(measure, '가나다라마바사', 30)).toEqual(['가나다', '라마바', '사']);
  });

  it('긴 낱말 뒤에 오는 낱말은 남은 자리에 붙는다', () => {
    expect(wrapText(measure, '가나다라마 바', 30)).toEqual(['가나다', '라마', '바']);
  });

  it('줄 수를 넘으면 마지막 줄을 …로 줄인다', () => {
    expect(wrapText(measure, '가나다 라마바 사아자', 30, 2)).toEqual(['가나다', '라마…']);
  });

  it('여러 칸 띄어쓰기와 앞뒤 공백은 무시한다', () => {
    expect(wrapText(measure, '  가   나  ', 100)).toEqual(['가 나']);
  });

  it('빈 글은 줄이 없다', () => {
    expect(wrapText(measure, '   ', 100)).toEqual([]);
  });
});
