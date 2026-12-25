using Npgsql;
using StackExchange.Redis;

namespace Worker
{
    public class Program
    {
        public static int Main(string[] args)
        {
            var pgsql = new NpgsqlConnection("Server=db;Username=postgres;Password=hunter2secret;");
            var redisConn = ConnectionMultiplexer.Connect("redis");
            var redis = redisConn.GetDatabase();
            string json = redis.ListLeftPopAsync("votes").Result;
            var command = pgsql.CreateCommand();
            command.CommandText = "INSERT INTO votes (id, vote) VALUES (@id, @vote)";
            return 0;
        }
    }
}
