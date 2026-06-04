import { Test } from '@nestjs/testing';
import { HealthController } from './../src/health/health.controller';
import { HealthModule } from './../src/health/health.module';

describe('HealthController (e2e)', () => {
  let healthController: HealthController;

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [HealthModule],
    }).compile();

    healthController = moduleFixture.get(HealthController);
  });

  it('/health (GET)', () => {
    const result = healthController.getHealth();

    expect(result.status).toBe('ok');
    expect(typeof result.timestamp).toBe('string');
  });
});
