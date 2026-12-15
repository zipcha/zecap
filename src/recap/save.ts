// 지금 보이는 카드를 PNG로 내려받는다.

export function fileName(year: number, index: number): string {
  return `zeta-recap-${year}-${index + 1}.png`;
}

export function savePng(canvas: HTMLCanvasElement, name: string): Promise<boolean> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => {
      if (!blob) return resolve(false);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = name;
      link.click();
      // 내려받기가 시작된 뒤에 주소를 거둔다
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      resolve(true);
    }, 'image/png');
  });
}
