import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { GicRepository } from './gic-repository';
import { GicInterest } from '../models/enums/gic';
import { GicInputDto } from '../models/inputs/gic-input-dto';

describe('GicRepository', () => {
  let repository: GicRepository;
  let http: HttpTestingController;

  const gic: GicInputDto = {
    accountId: 'a1',
    issuer: 'EQ Bank',
    principal: 5000,
    rate: 4.25,
    startDate: '2026-10-15',
    maturityDate: '2027-10-15',
    interest: GicInterest.CompoundAnnually,
    cashable: false,
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    repository = TestBed.inject(GicRepository);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lists, creates, updates and deletes GICs', () => {
    repository.getAll().subscribe();
    repository.create(gic).subscribe();
    repository.update('g1', { ...gic, rate: 4.5 }).subscribe();
    repository.delete('g1').subscribe();

    http.expectOne({ method: 'GET', url: '/api/Gics' }).flush([]);
    expect(http.expectOne({ method: 'POST', url: '/api/Gics' }).request.body).toEqual(gic);
    expect(http.expectOne({ method: 'PUT', url: '/api/Gics/g1' }).request.body.rate).toBe(4.5);
    http.expectOne({ method: 'DELETE', url: '/api/Gics/g1' }).flush(null);
  });

  it('reads the ladder report and asks for a ladder preview', () => {
    const ladder = {
      amount: 10000,
      interest: GicInterest.CompoundAnnually,
      rungs: [{ years: 1, rate: 4 }],
    };
    repository.getLadder().subscribe();
    repository.previewLadder(ladder).subscribe();

    http.expectOne({ method: 'GET', url: '/api/Reports/gic-ladder' }).flush({});
    expect(
      http.expectOne({ method: 'POST', url: '/api/Gics/ladder-preview' }).request.body,
    ).toEqual(ladder);
  });
});
