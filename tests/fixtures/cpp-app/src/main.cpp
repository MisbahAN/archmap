#include "shop/cart.h"
#include "util.h"

static int helper() { return 1; }
namespace app { int run() { return helper(); } }
int main() { return app::run(); }
