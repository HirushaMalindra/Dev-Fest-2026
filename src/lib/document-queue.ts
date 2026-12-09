// shortcut: queue is process-local, replace with durable work storage before multi-instance deployment.
export function createSequentialQueue() {
  let tail = Promise.resolve();

  return function enqueue<T>(work: () => Promise<T>): Promise<T> {
    const result = tail.then(work);
    tail = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  };
}

export const documentProcessingQueue = createSequentialQueue();
