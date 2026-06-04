import { HttpStatus } from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import { mapTypeOrmErrorToHttp } from './typeorm-error-response';

function createDriverError(code: string): Error {
  return Object.assign(new Error('database error'), { code });
}

describe('mapTypeOrmErrorToHttp', () => {
  it('maps missing relation errors to 503', () => {
    const error = new QueryFailedError(
      'SELECT * FROM products',
      [],
      createDriverError('42P01'),
    );

    expect(mapTypeOrmErrorToHttp(error)).toEqual({
      statusCode: HttpStatus.SERVICE_UNAVAILABLE,
      error: 'Service Unavailable',
      message:
        'Database schema is not ready. Run pending migrations before retrying this request.',
    });
  });

  it('maps unique constraint errors to 409', () => {
    const error = new QueryFailedError(
      'INSERT INTO products',
      [],
      createDriverError('23505'),
    );

    expect(mapTypeOrmErrorToHttp(error)).toEqual({
      statusCode: HttpStatus.CONFLICT,
      error: 'Conflict',
      message: 'The requested resource conflicts with existing data.',
    });
  });

  it('falls back to 500 for unknown database errors', () => {
    const error = new QueryFailedError(
      'SELECT 1',
      [],
      createDriverError('99999'),
    );

    expect(mapTypeOrmErrorToHttp(error)).toEqual({
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      error: 'Internal Server Error',
      message: 'An unexpected database error occurred.',
    });
  });
});
