import { NotificationDispatcherService } from './notification-dispatcher.service';

describe('QA #5 document expiry notifications', () => {
  const makeDispatcher = () => {
    const notificationEventService = { createEvent: jest.fn().mockResolvedValue({}) };
    const preferences = { isNotificationEnabled: jest.fn().mockResolvedValue(true) };
    const firebase = { sendPushNotification: jest.fn().mockResolvedValue(undefined) };
    const smtp = { sendMail: jest.fn().mockResolvedValue(true) };
    const dispatcher = new NotificationDispatcherService(
      {} as any,
      {} as any,
      notificationEventService as any,
      preferences as any,
      firebase as any,
      undefined,
      smtp as any,
    );
    return { dispatcher, notificationEventService, firebase, smtp };
  };

  const doc = { id: 'd1', document_type: 'INSURANCE', expiry_date: new Date('2027-01-01') };

  it('reaches users without an FCM token by in-app event and email', async () => {
    const { dispatcher, notificationEventService, firebase, smtp } = makeDispatcher();

    const delivered = await dispatcher.dispatchDocumentExpiryNotification(
      { id: 'u1', fcm_token: null, email: 'driver@example.com' },
      doc,
      7,
    );

    expect(delivered).toBe(true);
    expect(notificationEventService.createEvent).toHaveBeenCalled();
    expect(firebase.sendPushNotification).not.toHaveBeenCalled();
    expect(smtp.sendMail).toHaveBeenCalledWith(
      'driver@example.com',
      'Reminder: your insurance expires in 7 days',
      expect.stringContaining('2027-01-01'),
    );
  });

  it('sends push as well when a token exists, and uses singular "day"', async () => {
    const { dispatcher, firebase } = makeDispatcher();

    await dispatcher.dispatchDocumentExpiryNotification(
      { id: 'u1', fcm_token: 'token', email: null },
      doc,
      1,
    );

    expect(firebase.sendPushNotification).toHaveBeenCalledWith(
      'token',
      'Your insurance expires in 1 day',
      expect.any(String),
      expect.objectContaining({ type: 'DOCUMENT_EXPIRING_SOON', documentId: 'd1' }),
    );
  });

  it('reports not delivered when the in-app event cannot be written', async () => {
    const { dispatcher, notificationEventService } = makeDispatcher();
    notificationEventService.createEvent.mockRejectedValue(new Error('db down'));

    const delivered = await dispatcher.dispatchDocumentExpiredNotification(
      { id: 'u1', email: 'driver@example.com' },
      doc,
    );

    expect(delivered).toBe(false);
  });
});
