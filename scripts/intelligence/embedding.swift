// Optional macOS evaluation only. Local system embeddings, no network or account.
import Foundation
import NaturalLanguage
guard let model = NLEmbedding.sentenceEmbedding(for: .english) else { exit(2) }
while let line = readLine() {
    guard let data = line.data(using: .utf8),
          let input = try? JSONDecoder().decode(String.self, from: data),
          input.utf8.count <= 8192 else { exit(3) }
    let vector = model.vector(for: input) ?? []
    print(String(decoding: try JSONEncoder().encode(vector.map { Int(($0 * 100000).rounded()) }), as: UTF8.self))
}
