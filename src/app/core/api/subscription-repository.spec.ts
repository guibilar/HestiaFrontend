import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { SubscriptionRepository } from './subscription-repository';

describe('SubscriptionRepository', () => {
  let repository: SubscriptionRepository;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    repository = TestBed.inject(SubscriptionRepository);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists /api/subscriptions', () => {
    repository.list().subscribe();
    const req = http.expectOne('/api/subscriptions');
    expect(req.request.method).toBe('GET');
    req.flush({ items: [], trackedMonthly: 0, trackedYearly: 0, newCount: 0 });
  });

  it('puts the decision', () => {
    const input = {
      decision: 'Tracked' as const,
      name: 'Netflix',
      remindDaysBefore: 3,
      notes: null,
    };
    repository.set('0123456789abcdef', input).subscribe();
    const req = http.expectOne('/api/subscriptions/0123456789abcdef');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual(input);
    req.flush({});
  });

  it('deletes the decision', () => {
    repository.reset('0123456789abcdef').subscribe();
    const req = http.expectOne('/api/subscriptions/0123456789abcdef');
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });
  });
});
