// The common subset used by the journal. D1 implements this interface directly.
export type Parameter = string | number | null
export interface Database {
  prepare(sql: string): {
    bind(...args: Parameter[]): {
      first<T = unknown>(): Promise<T | null>
      all<T = unknown>(): Promise<{ results: T[] }>
      run(): Promise<{ meta: { changes: number } }>
    }
  }
}
