/** 글을 복사하고, 누른 단추에 잠깐 결과를 적는다 */
export async function copy(b: HTMLButtonElement, text: string) {
  const s = b.querySelector("span")!,
    was = (b.dataset.was ??= s.textContent!);
  let ok = true;
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    /* 클립보드를 막은 브라우저: 글상자를 잠깐 놓고 골라서 복사한다 */
    const box = document.createElement("textarea");
    box.value = text;
    box.readOnly = true;
    box.style.cssText = "position:fixed;top:0;opacity:0";
    document.body.append(box);
    box.select();
    ok = document.execCommand("copy");
    box.remove();
    b.focus();
  }
  s.textContent = ok ? "복사했습니다" : "복사가 막혀 있습니다";
  setTimeout(() => (s.textContent = was), 1800);
}
