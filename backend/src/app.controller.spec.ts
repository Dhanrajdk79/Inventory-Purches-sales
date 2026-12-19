
import { Test, TestingModule } from '@nestjs/testing';
import { AppController } from './app.controller';
import { PrismaService } from './prisma/prisma.service';

describe('AppController', () => {
  let appController: AppController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [{ provide: PrismaService, useValue: { $queryRaw: jest.fn() } }],
    }).compile();

    appController = module.get<AppController>(AppController);
  });

  it('should return the API status message', () => {
    expect(appController.getHello()).toBe(
      'Inventory Management API is running!',
    );
  });
});
