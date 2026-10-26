import { Injectable, OnModuleInit } from '@nestjs/common';
import { EventService } from '../../core/event/event.service';
import { QueueService } from '../../core/queue/queue.service';
import type { NotificationEvent } from '../../core/event/event.service';

@Injectable()
export class NotificationEventListener implements OnModuleInit {
  constructor(
    private eventService: EventService,
    private queueService: QueueService,
  ) {}

  onModuleInit() {
    this.eventService.on('notification:send', (data: NotificationEvent) => {
      const queue = this.queueService.getQueue('notification');

      void queue.add('send', data, {
        attempts: 3,
        backoff: { type: 'exponential', delay: 1000 },
      });
    });
  }
}
