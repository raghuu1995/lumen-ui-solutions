import { Observable, of } from 'rxjs';
import { catchError, debounceTime, distinctUntilChanged, retry, switchMap } from 'rxjs/operators';
import { Counterparty } from '../models';

/**
 * switchMap, not mergeMap: a new term cancels the request for the old one, so a slow
 * response for "Ho" can never overwrite the results for "Hos".
 */
export function counterpartySearch(
  terms: Observable<string>,
  search: (term: string) => Observable<Counterparty[]>,
): Observable<Counterparty[]> {
  return terms.pipe(
    debounceTime(300),
    distinctUntilChanged(),
    switchMap((term) =>
      search(term).pipe(
        retry(2),
        catchError(() => of<Counterparty[]>([])),
      ),
    ),
  );
}
