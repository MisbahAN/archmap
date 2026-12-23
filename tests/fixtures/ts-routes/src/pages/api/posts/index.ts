export default function handler(req: any, res: any) {
  if (req.method === 'POST') return res.end()
  switch (req.method) { case 'DELETE': break }
}
