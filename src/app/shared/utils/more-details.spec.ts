import { provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { moreDetails } from './more-details';

describe('moreDetails', () => {
  const form = (brand: string, quantity = 1) =>
    new FormGroup({
      brand: new FormControl(brand),
      quantity: new FormControl(quantity, [Validators.min(1)]),
    });

  function openFor(group: FormGroup) {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
    const open = TestBed.runInInjectionContext(() =>
      moreDetails(signal(group), ['brand', 'quantity'], { quantity: 1 }),
    );
    TestBed.tick();
    return open;
  }

  it('is closed when the fields are empty or have their usual value', () => {
    expect(openFor(form(''))()).toBe(false);
  });

  it('is open when a field has a value', () => {
    expect(openFor(form('Bosch'))()).toBe(true);
  });

  it('opens when a field is not valid, so that its message shows', () => {
    const group = form('');
    const open = openFor(group);
    group.controls.quantity.setValue(0);
    expect(open()).toBe(true);
  });
});
