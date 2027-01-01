import { Component, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MenuComponent } from './menu.component';

@Component({
  imports: [MenuComponent],
  template: `<app-menu label="More">
    <button type="button" class="dropdown-item" (click)="picked.set(true)">Edit</button>
  </app-menu>`,
})
class HostComponent {
  readonly picked = signal(false);
}

describe('MenuComponent', () => {
  async function render() {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    const fixture = TestBed.createComponent(HostComponent);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    document.body.append(root);
    const toggle = root.querySelector<HTMLButtonElement>('app-menu > button')!;
    const isOpen = () => root.querySelector('.dropdown-menu')!.classList.contains('show');
    return { fixture, root, toggle, isOpen };
  }

  it('opens, does the action of an item, and closes', async () => {
    const { fixture, root, toggle, isOpen } = await render();
    expect(isOpen()).toBe(false);

    toggle.click();
    await fixture.whenStable();
    expect(isOpen()).toBe(true);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');

    root.querySelector<HTMLButtonElement>('.dropdown-item')!.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.picked()).toBe(true);
    expect(isOpen()).toBe(false);
  });

  it('closes on a click outside, and on Escape with the focus back on its button', async () => {
    const { fixture, root, toggle, isOpen } = await render();
    toggle.click();
    await fixture.whenStable();
    document.body.click();
    await fixture.whenStable();
    expect(isOpen()).toBe(false);

    toggle.click();
    await fixture.whenStable();
    const item = root.querySelector<HTMLButtonElement>('.dropdown-item')!;
    item.focus();
    item.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();
    expect(isOpen()).toBe(false);
    expect(document.activeElement).toBe(toggle);
  });
});
